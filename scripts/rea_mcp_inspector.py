#!/usr/bin/env python3
"""Discover and invoke a REA MCP analysis tool for one selected target."""
from __future__ import annotations
import asyncio, json, os, pathlib, sys
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = pathlib.Path(__file__).resolve().parents[1]
TARGETS = {
    "studio": ROOT / "studio",
    "website": ROOT / "index.html",
    "gateway": ROOT / "gateway",
    "docs": ROOT / "README.md",
}

def select_tool(tools):
    matches = [t for t in tools if "analy" in t.name.lower()
               and any(x in (t.name + " " + t.description).lower()
                       for x in ("javascript", "web application", "application"))]
    if not matches:
        raise RuntimeError("No REA application analysis tool advertised: " +
                           ", ".join(t.name for t in tools[:100]))
    return matches[0]

def make_args(tool, path):
    props = (tool.inputSchema or {}).get("properties", {})
    for key in ("path", "application_path", "target_path", "directory", "root"):
        if key in props:
            return {key: str(path.resolve())}
    raise RuntimeError(f"Cannot map path to {tool.name}; schema properties={list(props)}")

async def main():
    target = os.environ.get("NLA_TARGET", "").strip()
    path = TARGETS.get(target)
    if path is None or not path.exists():
        raise RuntimeError(f"Unsupported or missing REA target: {target}")
    params = StdioServerParameters(command="npx",
        args=["--yes", "rea-agents@7.1.0", "mcp"],
        env={**os.environ, "NO_COLOR": "1"})
    async with stdio_client(params) as (reader, writer):
        async with ClientSession(reader, writer) as session:
            await session.initialize()
            catalog = await session.list_tools()
            tool = select_tool(catalog.tools)
            args = make_args(tool, path)
            result = await session.call_tool(tool.name, args)
            if result.isError:
                message = "\\n".join(b.text for b in result.content if getattr(b, "text", None))
                raise RuntimeError("REA tool error: " + message[:5000])
            evidence = {
                "provider": "REA MCP", "package": "rea-agents@7.1.0",
                "tool": tool.name, "target": target,
                "target_path": str(path.relative_to(ROOT)), "arguments": args,
                "structured_content": getattr(result, "structuredContent", None),
                "content": [b.text[:10000] for b in result.content if getattr(b, "text", None)],
                "is_error": False}
            print(json.dumps(evidence, ensure_ascii=False, default=str)[:100000])

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception as exc:
        print(f"REA MCP ERROR: {type(exc).__name__}: {exc}", file=sys.stderr)
        raise SystemExit(1)
