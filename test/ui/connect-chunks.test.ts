import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A Jira answer arrives in chunks, and a chunk boundary may fall inside a multi-byte character. The https module is
// replaced, so nothing here goes out; each test says how the body is cut.
let chunks: Buffer[] = [];
vi.mock("node:https", () => ({
  request: (_opts: unknown, cb: (res: EventEmitter & { statusCode: number }) => void) => {
    const req = Object.assign(new EventEmitter(), {
      end() {
        const res = Object.assign(new EventEmitter(), { statusCode: 200 });
        cb(res);
        for (const c of chunks) res.emit("data", c);
        res.emit("end");
      },
      destroy() {},
    });
    return req;
  },
}));
vi.mock("node:child_process", () => ({
  execFile: (_c: string, _a: string[], _o: unknown, done: (e: null, out: string) => void) => {
    done(null, "");
    return { stdin: { end() {} } };
  },
}));

const { listProjects } = await import("../../ui/connect.js");
beforeEach(() => void (chunks = []));

const body = Buffer.from(JSON.stringify([{ key: "PROJ", name: "Über uns, à la carte, 日本語" }]), "utf8");

describe("a Jira answer cut inside a multi-byte character", () => {
  // 24, 35, 48 and 49 fall inside "Ü", "à" and "日" (2, 2 and 3 bytes); 1 and 30 fall between characters
  it.each([1, 24, 30, 35, 48, 49])("is read whole when the first chunk ends after %i bytes", async (cut) => {
    chunks = [body.subarray(0, cut), body.subarray(cut)];
    const r = await listProjects({ url: "https://jira.example.com", token: "abcdefgh12345" });
    expect(r).toMatchObject({ ok: true, projects: [{ key: "PROJ", name: "Über uns, à la carte, 日本語" }] });
  });
  it("is read whole when every byte is its own chunk", async () => {
    chunks = [...body].map((b) => Buffer.from([b]));
    const r = await listProjects({ url: "https://jira.example.com", token: "abcdefgh12345" });
    expect(r).toMatchObject({ ok: true, projects: [{ name: "Über uns, à la carte, 日本語" }] });
  });
});
