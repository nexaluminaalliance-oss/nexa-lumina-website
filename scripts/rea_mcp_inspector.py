#!/usr/bin/env python3
"""Run one bounded REA MCP inspection against the selected NLA app area."""
from __future__ import annotations

import asyncio
import json
import os
import pathlib
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = pathlib.Path(__file__).resolve().parents[1]
TARGETS = {
    "studio": ROOT / "studio",
    "website": ROOT,
    "gateway": ROOT / "gateway",
    "docs": ROOT,
}


def choose_tool(tools):
    candidates = [
        tool for tool in tools
        if "javascript" in tool.name.lower()
        and ("application" in tool.name.lower() or "artifact" in tool.name.lower())
        and "analy" in tool.name.lower()
    ]
    if not candidates:
        raise RuntimeError(
            "REA MCP did not advertise a JavaScript application analysis tool. "
            "Available tools: " + ", ".join(tool.name for tool in tools[:80])
        )
    return candidates[0]


def build_arguments(tool, target_path: pathlib.Path):
    schema = tool.inputSchema or {}
    properties = schema.get("properties", {})
    for key in ("path", "application_path", "target_path", "directory"):
        if key in properties:
            return {key: str(target_path.resolve())}
    required = schema.get("required", [])
    raise RuntimeError(
        f"Cannot safely infer required path argument for REA tool {tool.name}; "
        f"required={required}, properties={list(properties)}"
    )


async def main():
    target = os.environ.get("NLA_TARGET", "").strip()
    target_path = TARGETS.get(target)
    if target_path is None or not target_path.exists():
        raise RuntimeError(f"No REA inspection path for target: {target}")

    params = StdioServerParameters(
        command="npx",
        args=["--yes", "rea-agents@7.1.0", "mcp"],
        env={**os.environ, "NO_COLOR": "1"},
    )
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            listed = await session.list_tools()
            tool = choose_tool(listed.tools)
            arguments = build_arguments(tool, target_path)
            result = await session.call_tool(tool.name, arguments)
            if result.isError:
                message = "\\n".join(
                    block.text for block in result.content
                    if getattr(block, "text", None)
                )
                raise RuntimeError("REA inspection failed: " + message[:5000])
            payload = {
                "server": "rea-agents@7.1.0",
                "tool": tool.name,
                "target": target,
                "target_path": str(target_path.relative_to(ROOT)),
                "arguments": arguments,
                "structured_content": getattr(result, "structuredContent", None),
                "content": [
                    {"type": getattr(block, "type", "unknown"),
                     "text": getattr(block, "text", "")[:12000]}
                    for block in result.content
                    if getattr(block, "text", None)
                ],
                "is_error": False,
            }
            encoded = json.dumps(payload, ensure_ascii=False, default=str)
            print(encoded[:120000])


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception as exc:
        print(f"REA MCP ERROR: {type(exc).__name__}: {exc}", file=sys.stderr)
        raise SystemExit(1)
