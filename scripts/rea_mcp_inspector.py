#!/usr/bin/env python3
"""Schema-driven, fail-closed REA MCP inspection for an NLA JavaScript target."""
from __future__ import annotations

import asyncio
import json
import os
import pathlib
import sys
import traceback
from typing import Any

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = pathlib.Path(__file__).resolve().parents[1]
TARGETS = {
    "studio": ROOT / "studio",
    "website": ROOT,
    "gateway": ROOT / "gateway",
    "apps_creator": ROOT / "apps-creator",
}
ANALYSIS_TOOL = "analyze_javascript_application"
SESSION_TOOL = "binary_session"


def fail(message: str) -> None:
    raise RuntimeError(message)


def structured(result: Any) -> dict[str, Any]:
    value = getattr(result, "structuredContent", None)
    if isinstance(value, dict):
        return value
    for block in getattr(result, "content", []) or []:
        raw = getattr(block, "text", None)
        if not isinstance(raw, str):
            continue
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, dict):
            return parsed
    return {}


def text_diagnostics(result: Any) -> str:
    parts = [
        block.text for block in (getattr(result, "content", []) or [])
        if isinstance(getattr(block, "text", None), str)
    ]
    return "\\n".join(parts)[:6000] or "No diagnostic text returned."


def tool_by_name(tools: list[Any], name: str) -> Any:
    matches = [tool for tool in tools if getattr(tool, "name", None) == name]
    if len(matches) != 1:
        fail(f"Expected exactly one advertised {name!r} tool; found {len(matches)}.")
    return matches[0]


def availability_for(payload: dict[str, Any], tool_name: str) -> tuple[str, str]:
    # REA binary_session groups expose a boolean "available" field.
    result = payload.get("result")
    availability = result.get("tool_availability") if isinstance(result, dict) else None
    if not isinstance(availability, dict):
        availability = payload.get("tool_availability")
    if not isinstance(availability, dict):
        fail(
            "binary_session response did not contain result.tool_availability "
            "(or a direct tool_availability field); received keys: "
            + ", ".join(sorted(str(key) for key in payload))
        )
    groups = availability.get("groups")
    if not isinstance(groups, list):
        fail("binary_session tool_availability.groups is missing or malformed.")

    matches: list[tuple[str, str]] = []
    for group in groups:
        if not isinstance(group, dict):
            continue
        names = group.get("names")
        if isinstance(names, list) and tool_name in names:
            available = group.get("available")
            if not isinstance(available, bool):
                fail(
                    f"REA availability group for {tool_name} has no boolean "
                    "'available' field; refusing to infer status."
                )
            status = "available" if available else "unavailable"
            reason = "" if available else str(
                group.get("reason") or group.get("remediation") or "no reason supplied"
            )
            matches.append((status, reason))
    if len(matches) != 1:
        fail(f"Could not uniquely resolve live availability for {tool_name}; matches={len(matches)}.")
    return matches[0]


def build_analysis_args(tool: Any, target_path: pathlib.Path) -> dict[str, Any]:
    schema = getattr(tool, "inputSchema", None)
    if not isinstance(schema, dict):
        fail(f"{ANALYSIS_TOOL} has no usable input schema.")
    properties = schema.get("properties")
    required = schema.get("required", [])
    if not isinstance(properties, dict) or not isinstance(required, list):
        fail(f"{ANALYSIS_TOOL} input schema is malformed.")

    if "input_path" not in properties:
        fail(f"{ANALYSIS_TOOL} schema does not advertise input_path; refusing to guess.")
    args: dict[str, Any] = {"input_path": str(target_path)}
    if "detail" in properties:
        args["detail"] = "summary"

    missing = [name for name in required if name not in args]
    if missing:
        fail(f"{ANALYSIS_TOOL} has unsupported required arguments: {missing}.")
    return args


async def main() -> None:
    target = os.environ.get("NLA_TARGET", "").strip()
    path = TARGETS.get(target)
    if path is None:
        fail(f"Unsupported REA JavaScript target: {target!r}. Supported: {', '.join(TARGETS)}.")
    if not path.exists():
        fail(f"Selected target does not exist: {path}")
    resolved = path.resolve()
    if not resolved.is_relative_to(ROOT.resolve()):
        fail("Selected target resolves outside the repository root.")

    params = StdioServerParameters(
        command="npx",
        args=["--yes", "rea-agents@7.1.0", "mcp"],
        env={**os.environ, "NO_COLOR": "1"},
    )
    async with stdio_client(params) as (reader, writer):
        async with ClientSession(reader, writer) as session:
            await session.initialize()
            catalog = await session.list_tools()
            tools = list(catalog.tools)

            session_tool = tool_by_name(tools, SESSION_TOOL)
            session_schema = getattr(session_tool, "inputSchema", None)
            if not isinstance(session_schema, dict):
                fail("binary_session has no usable input schema.")
            session_required = session_schema.get("required", [])
            if session_required not in ([], None):
                fail(
                    "binary_session advertises required arguments "
                    f"{session_required}; the documented empty-argument call is unsafe."
                )
            session_properties = session_schema.get("properties")
            if session_properties is not None and not isinstance(session_properties, dict):
                fail("binary_session input schema has malformed properties.")

            session_result = await session.call_tool(SESSION_TOOL, {})
            if session_result.isError:
                fail("binary_session failed: " + text_diagnostics(session_result))
            session_payload = structured(session_result)
            availability_debug = session_payload.get("result", {}).get("tool_availability") if isinstance(session_payload.get("result"), dict) else session_payload.get("tool_availability")
            if isinstance(availability_debug, dict):
                print("REA availability response (diagnostic): " + json.dumps(availability_debug, ensure_ascii=False, default=str)[:12000], file=sys.stderr)
            else:
                print("REA binary_session response keys: " + ", ".join(sorted(str(key) for key in session_payload)), file=sys.stderr)
            status, reason = availability_for(session_payload, ANALYSIS_TOOL)
            if status.lower() not in {"available", "ready"}:
                fail(f"{ANALYSIS_TOOL} is not currently available ({status}): {reason}")

            analysis_tool = tool_by_name(tools, ANALYSIS_TOOL)
            args = build_analysis_args(analysis_tool, resolved)
            result = await session.call_tool(ANALYSIS_TOOL, args)
            if result.isError:
                fail(f"{ANALYSIS_TOOL} failed: " + text_diagnostics(result))

            payload = structured(result)
            normalized = payload.get("normalized_result")
            if not isinstance(normalized, dict):
                fail("REA returned no structured normalized_result; refusing to pass ambiguous evidence onward.")

            evidence = {
                "provider": "REA MCP",
                "package": "rea-agents@7.1.0",
                "tool": ANALYSIS_TOOL,
                "target": target,
                "target_path": str(path.relative_to(ROOT)) if path != ROOT else ".",
                "arguments": args,
                "availability": status,
                "evidence_id": payload.get("evidence_id"),
                "parent_evidence_id": payload.get("parent_evidence_id") or normalized.get("parent_evidence_id"),
                "normalized_result": normalized,
                "provenance": getattr(result, "_meta", None),
                "is_error": False,
            }
            encoded = json.dumps(evidence, ensure_ascii=False, default=str)
            if len(encoded.encode("utf-8")) > 100_000:
                fail("REA evidence exceeded the 100 KB bridge output limit.")
            print(encoded)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except BaseException as exc:
        print("REA MCP ERROR: full nested exception details follow:", file=sys.stderr)
        traceback.print_exception(type(exc), exc, exc.__traceback__, file=sys.stderr)
        raise SystemExit(1)
