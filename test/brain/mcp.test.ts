import { spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { describe, expect, it } from "vitest";
import { run } from "../../src/cli/main.js";
import { SUPPORTED_VERSIONS, TOOLS, handleLine, handleMessage } from "../../src/mcp/brain.js";
import { healthy, put } from "./helpers.js";

const send = (dir: string, method: string, params?: unknown, id: unknown = 1) =>
  handleMessage({ jsonrpc: "2.0", id, method, ...(params !== undefined && { params }) }, dir, (a) => run(a, dir)) as any;
const call = (dir: string, name: string, args: unknown) => send(dir, "tools/call", { name, arguments: args });
const payload = (r: any) => JSON.parse(r.result.content[0].text);

describe("brain MCP server", () => {
  it("initialize answers with a version it supports, the tools capability and its name", () => {
    const { dir } = healthy();
    const r = send(dir, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    expect(r.result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "liftoff-brain" } });
    expect(send(dir, "initialize", { protocolVersion: "1999-01-01" }).result.protocolVersion).toBe(SUPPORTED_VERSIONS[0]);
  });

  it("a notification gets no answer, ping gets an empty result, an unknown method an error", () => {
    const { dir } = healthy();
    expect(handleMessage({ jsonrpc: "2.0", method: "notifications/initialized" }, dir, (a) => run(a, dir))).toBeUndefined();
    expect(send(dir, "ping").result).toEqual({});
    expect(send(dir, "resources/list").error.code).toBe(-32601);
    expect(handleMessage([], dir, (a) => run(a, dir)) as any).toMatchObject({ error: { code: -32600 } });
    expect(handleLine("{not json", dir, (a) => run(a, dir))).toContain("-32700");
    expect(handleLine("  ", dir, (a) => run(a, dir))).toBeUndefined();
  });

  it("lists two read-only tools", () => {
    const { dir } = healthy();
    const tools = send(dir, "tools/list").result.tools;
    expect(tools.map((t: any) => t.name)).toEqual(["search", "get"]);
    expect(tools.every((t: any) => t.annotations.readOnlyHint === true && t.inputSchema.type === "object")).toBe(true);
    expect(TOOLS).toHaveLength(2);
  });

  it("search runs brain-search and returns its hits without the machine's folder", () => {
    const { dir } = healthy();
    const r = call(dir, "search", { query: "reset link expires", limit: 1 });
    expect(r.result.isError).toBe(false);
    const body = payload(r);
    expect(body.ok).toBe(true);
    expect(body).not.toHaveProperty("root");
    expect(body.hits).toHaveLength(1);
    expect(body.hits[0].path).toMatch(/^brain\/wiki\/learnings\//);
  });

  it("get returns a page, and refuses what brain-get refuses", () => {
    const { dir, raw } = healthy();
    const page = payload(call(dir, "get", { path: "brain/wiki/learnings/reset.md" }));
    expect(page).toMatchObject({ ok: true, title: "Reset", scope: "wiki" });
    const bad = call(dir, "get", { path: `brain/${raw}` });
    expect(bad.result.isError).toBe(true);
    expect(payload(bad).errors[0].code).toBe("page-not-found");
  });

  it("never serves the personal layer: not in search, not in get", () => {
    const { dir } = healthy();
    put(dir, ".liftoff/brain/notes/me.md", "my zebrafish note\n");
    expect(payload(call(dir, "search", { query: "zebrafish" })).hits).toEqual([]);
    expect(call(dir, "search", { query: "zebrafish", scope: "personal" }).result.isError).toBe(true);
    const got = call(dir, "get", { path: ".liftoff/brain/notes/me.md" });
    expect(got.result.isError).toBe(true);
    expect(got.result.content[0].text).toContain("personal layer");
  });

  it("a bad argument is a tool error the model can read, an unknown tool a protocol error", () => {
    const { dir } = healthy();
    const r = call(dir, "search", {});
    expect([r.result.isError, payload(r).errors[0].code]).toEqual([true, "search-invalid"]);
    expect(call(dir, "write", {}).error.code).toBe(-32602);
  });

  it("the built plugin answers over stdio, one JSON object per line, and stops when stdin closes", async () => {
    const { dir } = healthy();
    const child = spawn(process.execPath, [join("plugin", "bin", "liftoff.mjs"), "brain-mcp", "--root", dir], { stdio: ["pipe", "pipe", "ignore"] });
    const lines: any[] = [];
    createInterface({ input: child.stdout }).on("line", (l) => lines.push(JSON.parse(l)));
    const closed = new Promise((res) => child.on("close", res));
    const w = (o: unknown) => child.stdin.write(JSON.stringify(o) + "\n");
    w({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25" } });
    w({ jsonrpc: "2.0", method: "notifications/initialized" });
    w({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "search", arguments: { query: "reset link" } } });
    child.stdin.end();
    await closed;
    expect(lines.map((l) => l.id)).toEqual([1, 2]);
    expect(JSON.parse(lines[1].result.content[0].text).hits.length).toBeGreaterThan(0);
  }, 30_000);
});
