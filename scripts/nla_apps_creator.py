#!/usr/bin/env python3
"""Guardrailed DeepSeek-backed coding agent for NLA Apps Creator.

The model can propose file replacements only inside an explicit target area.
It cannot execute shell commands, edit workflows, alter secrets, or touch Hekima.
"""
from __future__ import annotations

import json
import os
import pathlib
import re
import sys
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
MAX_TASK = 6000
MAX_RESPONSE = 900_000
TARGETS = {
    "studio": ("studio/",),
    "website": ("index.html", "styles.css", "catalogue.md"),
    "gateway": ("gateway/",),
    "docs": ("README.md", "catalogue.md"),
}
PROTECTED = (".github/", ".git/", "Hekima/", "hekima/", "node_modules/")
SECRET_PATTERNS = (
    re.compile(r"sk-[A-Za-z0-9_-]{20,}"),
    re.compile(r"(?i)(api[_-]?key|token|secret)\s*[:=]\s*[\x27\x22][^\x27\x22]{12,}"),
)


def fail(message: str) -> None:
    print(f"ERROR: {message}", file=sys.stderr)
    raise SystemExit(1)


def allowed(path: str, target: str) -> bool:
    p = pathlib.PurePosixPath(path)
    if p.is_absolute() or ".." in p.parts or not path or "\\" in path:
        return False
    if any(path.startswith(prefix) for prefix in PROTECTED):
        return False
    return any(path == prefix or path.startswith(prefix) for prefix in TARGETS[target])


def read_context(target: str) -> list[dict[str, str]]:
    files: list[dict[str, str]] = []
    prefixes = TARGETS[target]
    for prefix in prefixes:
        candidate = ROOT / prefix
        paths = [candidate] if candidate.is_file() else sorted(candidate.rglob("*")) if candidate.is_dir() else []
        for path in paths:
            if not path.is_file() or any(part in {"node_modules", ".git"} for part in path.parts):
                continue
            rel = path.relative_to(ROOT).as_posix()
            if not allowed(rel, target):
                continue
            if path.stat().st_size > 100_000:
                continue
            try:
                content = path.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            files.append({"path": rel, "content": content})
    return files[:30]


def call_deepseek(task: str, target: str, context: list[dict[str, str]]) -> dict:
    key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    if not key:
        fail("Repository secret DEEPSEEK_API_KEY is not configured.")
    model = os.environ.get("DEEPSEEK_MODEL", "").strip() or "deepseek-chat"
    system = """You are NLA Apps Creator, a careful senior software engineer.
Return ONLY valid JSON with this exact shape:
{"summary":"short summary","files":[{"path":"relative/path","content":"complete replacement UTF-8 file content"}]}
You may only replace existing files supplied in the context. Never create files, delete files,
edit workflows, secrets, credentials, Hekima, or unrelated areas. Preserve existing behaviour.
Do not invent test results. Make the smallest complete change for the requested task.
If the task cannot be safely completed from supplied context, return files: [] and explain why in summary."""
    payload = {
        "model": model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": json.dumps({
                "target": target, "task": task, "existing_files": context
            }, ensure_ascii=False)},
        ],
    }
    req = urllib.request.Request(
        "https://api.deepseek.com/chat/completions",
        data=json.dumps(payload).encode(),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as response:
            raw = response.read(MAX_RESPONSE + 1)
    except urllib.error.HTTPError as exc:
        fail(f"DeepSeek returned HTTP {exc.code}; inspect provider configuration and quota.")
    except Exception as exc:
        fail(f"DeepSeek request failed: {type(exc).__name__}")
    if len(raw) > MAX_RESPONSE:
        fail("DeepSeek response exceeded the size limit.")
    try:
        body = json.loads(raw)
        content = body["choices"][0]["message"]["content"]
        result = json.loads(content)
    except Exception:
        fail("DeepSeek did not return the required JSON patch.")
    if not isinstance(result, dict) or not isinstance(result.get("files"), list):
        fail("Invalid patch structure.")
    return result


def main() -> None:
    task = os.environ.get("NLA_TASK", "").strip()
    target = os.environ.get("NLA_TARGET", "").strip()
    if not task or len(task) > MAX_TASK:
        fail(f"Task must contain 1–{MAX_TASK} characters.")
    if target not in TARGETS:
        fail("Unknown target area.")
    context = read_context(target)
    if not context:
        fail("No eligible source files found for this target.")
    result = call_deepseek(task, target, context)
    print("Agent summary:", str(result.get("summary", ""))[:2000])
    changes = result["files"]
    if not changes:
        fail("Agent made no changes. " + str(result.get("summary", ""))[:1000])
    known = {item["path"] for item in context}
    seen: set[str] = set()
    for item in changes:
        if not isinstance(item, dict) or not isinstance(item.get("path"), str) or not isinstance(item.get("content"), str):
            fail("Malformed file change.")
        path = item["path"]
        content = item["content"]
        if not allowed(path, target) or path not in known:
            fail(f"Rejected path outside existing target files: {path}")
        if path in seen:
            fail(f"Duplicate path in patch: {path}")
        if len(content.encode()) > 200_000:
            fail(f"Replacement too large: {path}")
        if any(pattern.search(content) for pattern in SECRET_PATTERNS):
            fail(f"Possible credential material in proposed file: {path}")
        seen.add(path)
    for item in changes:
        destination = (ROOT / item["path"]).resolve()
        if ROOT not in destination.parents:
            fail("Path escaped repository root.")
        destination.write_text(item["content"], encoding="utf-8")
        print("Updated:", item["path"])
    print(f"Applied {len(changes)} guarded file replacement(s).")


if __name__ == "__main__":
    main()
