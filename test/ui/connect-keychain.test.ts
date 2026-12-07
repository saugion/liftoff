import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Only macOS has the keychain. Elsewhere LiftOff must not run `security` (it would fail without a word) and must say
// that LIFTOFF_JIRA_TOKEN is the way.
const execFile = vi.fn();
vi.mock("node:child_process", () => ({ execFile: (...a: unknown[]) => execFile(...a) }));

const realPlatform = Object.getOwnPropertyDescriptor(process, "platform")!;
const setPlatform = (p: string) => Object.defineProperty(process, "platform", { value: p });
const url = new URL("https://jira.example.com");

describe("the Jira token without a keychain", () => {
  beforeEach(() => {
    execFile.mockReset();
    delete process.env.LIFTOFF_JIRA_TOKEN;
    vi.resetModules();
  });
  afterEach(() => {
    Object.defineProperty(process, "platform", realPlatform);
    delete process.env.LIFTOFF_JIRA_TOKEN;
  });

  it.each(["linux", "win32"])("%s: no keychain, so `security` is never run and nothing is saved", async (p) => {
    setPlatform(p);
    const c = await import("../../ui/connect.js");
    expect(c.hasKeychain()).toBe(false);
    expect(await c.storedToken(url)).toBeUndefined();
    expect(await c.saveToken(url, "abcdefgh1234")).toBe(false);
    expect(execFile).not.toHaveBeenCalled();
  });

  it("linux: the environment variable is used, and still nothing is saved", async () => {
    setPlatform("linux");
    process.env.LIFTOFF_JIRA_TOKEN = "token-from-env-1234";
    const c = await import("../../ui/connect.js");
    expect(c.tokenInEnv()).toBe(true);
    expect(await c.storedToken(url)).toBe("token-from-env-1234");
    expect(execFile).not.toHaveBeenCalled();
  });

  it("linux: without a token the answer says to set LIFTOFF_JIRA_TOKEN, not just 'no token'", async () => {
    setPlatform("linux");
    const c = await import("../../ui/connect.js");
    const r = await c.listProjects({ url: "https://jira.example.com" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe("no-token");
      expect(r.message).toContain("LIFTOFF_JIRA_TOKEN");
      expect(r.message).toMatch(/no keychain/i);
    }
    expect(execFile).not.toHaveBeenCalled();
  });

  it("darwin: the keychain is still asked", async () => {
    setPlatform("darwin");
    execFile.mockImplementation((_c: string, _a: string[], _o: unknown, cb: (e: null, out: string, err: string) => void) => {
      const p: any = { stdin: { end() {} }, on() {} };
      queueMicrotask(() => cb(null, "kc-token-12345\n", ""));
      return p;
    });
    const c = await import("../../ui/connect.js");
    expect(c.hasKeychain()).toBe(true);
    await c.storedToken(url);
    expect(execFile).toHaveBeenCalled();
    expect(execFile.mock.calls[0]![0]).toBe("security");
  });
});
