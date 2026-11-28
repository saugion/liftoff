import { existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { cliFrom, planText, put, repoAt, workspace } from "../plan/workspace-fixture.js";

vi.mock("../../src/cli/version.js", async (actual) => ({ ...(await actual<typeof import("../../src/cli/version.js")>()), INSTALLED_VERSION: "0.8.0" }));

const check = (dir: string) => cliFrom(dir, ["check-config"]);

describe("check-config inside a repository of a workspace", () => {
  it("stays config-missing in that folder and names the setup one level up", () => {
    const root = workspace();
    const { exitCode, body } = check(join(root, "api"));
    expect(exitCode).toBe(1);
    expect(body.root).toBe(join(root, "api"));
    expect(body.reasons.map((r: any) => r.code)).toEqual(["config-missing"]);
    expect(body.hint).toEqual({ nearestRoot: root, workspaceRoot: root });
  });

  it("adopts a repository left out, and one whose .git is a file (a worktree)", () => {
    const root = workspace({ extra: "workspace:\n  exclude: [web]\n" });
    expect(check(join(root, "web")).body.hint.workspaceRoot).toBe(root);
    put(root, "tree/.git", "gitdir: ../elsewhere");
    expect(check(join(root, "tree")).body.hint.workspaceRoot).toBe(root);
  });

  it("is not offered inside a stray clone of a monorepo, left out and holding no module", () => {
    const root = workspace({ repos: ["old-clone"], rootRepo: true, extra: "workspace:\n  exclude: [old-clone]\n" });
    expect(check(join(root, "old-clone")).body.hint).toEqual({ nearestRoot: root });
  });

  it("is offered when the setup above cannot be read, so that its own problem is the one reported", () => {
    const root = workspace();
    writeFileSync(join(root, "liftoff.yaml"), "bogus: 1\n");
    expect(check(join(root, "api")).body.hint.workspaceRoot).toBe(root);
  });

  it("looks one level up only", () => {
    const root = workspace();
    repoAt(root, "group/deep");
    expect(check(join(root, "group", "deep")).body.hint.workspaceRoot).toBeUndefined();
  });

  it("is not offered to a folder with no .git, a submodule, or a hidden folder", () => {
    const root = workspace({ repos: ["api", "lib", ".cache"] });
    mkdirSync(join(root, "docs"));
    put(root, ".gitmodules", '[submodule "lib"]\n\tpath = lib\n');
    for (const f of ["docs", "lib", ".cache"]) expect(check(join(root, f)).body.hint.workspaceRoot, f).toBeUndefined();
  });

  it("is not offered when the repository has its own liftoff.yaml, which it uses", () => {
    const root = workspace();
    writeFileSync(join(root, "api", "liftoff.yaml"), "bogus: 1\n");
    const { body } = check(join(root, "api"));
    expect(body.reasons.map((r: any) => r.code)).toEqual(["config-invalid"]);
    expect(body.hint).toBeUndefined();
  });

  it("follows the real path: a link to a repository adopts, a link out of the workspace does not", () => {
    const root = workspace();
    const other = workspace({ repos: [] });
    symlinkSync(join(root, "api"), join(other, "shortcut"));
    expect(check(join(other, "shortcut")).body.hint.workspaceRoot).toBe(root);
    const away = workspace({ repos: ["real"] });
    symlinkSync(join(away, "real"), join(root, "linked"));
    expect(check(join(root, "linked")).body.hint.workspaceRoot).toBe(away);
  });

  it("with --root on the parent, every command uses it and state is written only there", () => {
    const root = workspace();
    const child = join(root, "api");
    put(root, ".liftoff/plans/PROJ-1.md", planText(["Repository: api"]));
    put(root, ".liftoff/tmp/PROJ-1.json", JSON.stringify({ key: "PROJ-1", summary: "S", issue_type: { name: "Story" }, description: "x" }));
    expect(cliFrom(child, ["check-config", "--root", root]).body.reasons.map((r: any) => r.code)).toEqual(["not-applied"]);
    expect(cliFrom(child, ["parse-ticket", "--root", root, "--file", ".liftoff/tmp/PROJ-1.json"]).body.ok).toBe(true);
    expect(cliFrom(child, ["plan", "--root", root, "--key", "PROJ-1", "--approve"]).body.approvedValid).toBe(true);
    expect(existsSync(join(root, ".liftoff", ".gitignore"))).toBe(true);
    expect(existsSync(join(child, ".liftoff"))).toBe(false);
  });
});
