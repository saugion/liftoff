import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { cliFrom, planText, put, repoAt, workspace } from "./workspace-fixture.js";

vi.mock("../../src/cli/version.js", async (actual) => ({ ...(await actual<typeof import("../../src/cli/version.js")>()), INSTALLED_VERSION: "0.8.0" }));

const TICKET = JSON.stringify({ key: "PROJ-1", summary: "S", issue_type: { name: "Story" }, description: "x" });
const parse = (root: string) => {
  put(root, "t.json", TICKET);
  return cliFrom(root, ["parse-ticket", "--file", "t.json"]).body;
};
const plan = (root: string, sections: string[], ...args: string[]) => {
  put(root, ".liftoff/plans/PROJ-1.md", planText(sections));
  return cliFrom(root, ["plan", "--key", "PROJ-1", ...args]);
};
const again = (root: string, ...args: string[]) => cliFrom(root, ["plan", "--key", "PROJ-1", ...args]);

describe("which module is in which repository", () => {
  it("parse-ticket and plan report the repositories and each module's one", () => {
    const root = workspace({ rootRepo: true, extra: "workspace:\n  exclude: [web]\n" });
    const expected = {
      repositories: [
        { folder: "api", leftOut: false },
        { folder: "web", leftOut: true },
      ],
      rootRepository: true,
      modules: [
        { id: "api", path: "api", repository: "api" },
        { id: "web", path: "web/app", repository: "web" },
        { id: "ops", path: "tools/ops", repository: "." },
      ],
    };
    expect(parse(root).workspace).toEqual(expected);
    expect(plan(root, ["Repository: api"]).body.workspace).toEqual({ ...expected, changed: ["api"] });
  });

  it("a module at the root has no repository when the root has no .git", () => {
    expect(parse(workspace()).workspace.modules[2]).toEqual({ id: "ops", path: "tools/ops", repository: null });
  });

  it("the merge request command names its description file where it is, from any folder", () => {
    const root = workspace();
    const { build } = parse(root);
    expect(build.mrDescriptionFile).toBe(".liftoff/plans/PROJ-1.mr.md");
    expect(build.mrCreate).toContain(`--description-file '${join(root, ".liftoff/plans/PROJ-1.mr.md")}'`);
  });

  it.each([
    ["no repository below", { repos: [] as string[] }],
    ["a submodule only", { repos: ["lib"] }],
    ["a repository left out that holds no module", { repos: ["old-clone"], extra: "workspace:\n  exclude: [old-clone]\n" }],
  ])("is a monorepo with %s: nothing changes", (_name, o) => {
    const root = workspace({ ...o, rootRepo: true });
    put(root, ".gitmodules", '[submodule "lib"]\n\tpath = lib\n');
    const parsed = parse(root);
    expect(parsed.workspace).toBeUndefined();
    expect(parsed.build.mrCreate).toContain("--description-file '.liftoff/plans/PROJ-1.mr.md'");
    const { body } = plan(root, ["no line at all", "Repository: nowhere\nRepository: twice"], "--approve");
    expect(body.approvedValid).toBe(true);
    expect(body.workspace).toBeUndefined();
    expect(body.sections[0]).toEqual({ n: 1, title: "Part 1", done: 0, total: 1 });
  });

  it("a stray clone that is not left out makes a workspace, and so does a left out repository with a module", () => {
    expect(parse(workspace({ repos: ["old-clone"], rootRepo: true })).workspace).toBeDefined();
    expect(parse(workspace({ repos: ["api"], extra: "workspace:\n  exclude: [api]\n" })).workspace).toBeDefined();
  });
});

describe("Repository: in a plan section", () => {
  const errors = (body: Record<string, any>) => body.errors as { code: string; message: string; section: number; candidates: string[] }[];

  it("is read for each section", () => {
    const { body } = plan(workspace({ rootRepo: true }), ["Repository: web", "\nRepository: api", "Repository: .", "Repository: web"]);
    expect(body.sections.map((s: any) => s.repository)).toEqual(["web", "api", ".", "web"]);
    expect(body.workspace.changed).toEqual([".", "api", "web"]);
    expect(body.warnings).toBeUndefined();
  });

  it.each([[[] as string[]], [["--approve"]]])("a missing line is refused with the repositories the section touches (%j)", (args) => {
    const root = workspace();
    const { exitCode, body } = plan(root, ["Repository: api", "Change `web/app/main.ts`"], ...args);
    expect(exitCode).toBe(1);
    expect(errors(body)).toHaveLength(1);
    expect(errors(body)[0]).toMatchObject({ code: "plan-invalid", section: 2, candidates: ["web"] });
    expect(errors(body)[0]!.message).toContain("Repository: ");
    expect(readFileSync(join(root, ".liftoff/plans/PROJ-1.md"), "utf8")).toContain("status: draft");
  });

  it("when the section's text names no module, every repository is a candidate; the word alone names none", () => {
    expect(errors(plan(workspace({ rootRepo: true }), ["Call the api"]).body)[0]!.candidates).toEqual(["api", "web", "."]);
    expect(errors(plan(workspace(), ["Edit `api`"]).body)[0]!.candidates).toEqual(["api"]);
  });

  it("a section without the line that names two repositories is to be split", () => {
    const e = errors(plan(workspace(), ["Edit `api/a.ts` and `web/app/b.ts`"]).body)[0]!;
    expect(e.candidates).toEqual(["api", "web"]);
    expect(e.message).toContain("one section each");
  });

  it("a section that names files of another repository is accepted, with a warning", () => {
    const root = workspace({ rootRepo: true });
    const { body } = plan(
      root,
      ["Repository: api\nEdit `api/a.ts`, `web/README.md` and `tools/ops/run.sh`", "Repository: web\nEdit `web/app/b.ts`"],
      "--approve",
    );
    expect(body.approvedValid).toBe(true);
    expect(body.warnings).toEqual([{ code: "repository-mismatch", message: expect.stringContaining('section 1 ("Part 1") is for api') }]);
    expect(body.warnings[0].message).toContain("web, .");
  });

  it("'none' is for a section that changes nothing: accepted, no warning, no repository changed", () => {
    const root = workspace();
    const { body } = plan(root, ["Repository: none\nRead `api/a.ts` and `web/app/b.ts`", "Repository: api"], "--approve");
    expect(body.approvedValid).toBe(true);
    expect(body.sections.map((s: any) => s.repository)).toEqual(["none", "api"]);
    expect(body.workspace.changed).toEqual(["api"]);
    expect(body.warnings).toBeUndefined();
    expect(plan(root, ["Repository: none"]).body.workspace.changed).toEqual([]);
  });

  it("a refusal says when to write 'none'; a repository called none keeps its own name", () => {
    expect(errors(plan(workspace(), ["look around"]).body)[0]!.message).toContain('"Repository: none"');
    const { body } = plan(workspace({ repos: ["api", "none"] }), ["Repository: none"]);
    expect(body.workspace.changed).toEqual(["none"]);
  });

  it("an unknown value is refused", () => {
    const e = errors(plan(workspace(), ["Repository: mobile"]).body)[0]!;
    expect(e).toMatchObject({ section: 1, candidates: ["api", "web"] });
    expect(e.message).toContain("mobile");
  });

  it("two lines are refused: a step that spans two repositories is two sections", () => {
    const e = errors(plan(workspace(), ["Repository: api\nRepository: web"]).body)[0]!;
    expect(e.section).toBe(1);
    expect(e.message).toContain("two sections");
  });

  it("the line goes directly under the heading; one inside a code block or a Note is not one", () => {
    expect(errors(plan(workspace(), ["Some text first\nRepository: api"]).body)[0]!.message).toContain("directly under the heading");
    expect(plan(workspace(), ["Note: moved\nRepository: api\n```\nRepository: web\n```\nNote: Repository: web"]).body.ok).toBe(true);
  });

  it("'.' and root files need a .git at the root, and the refusal says how to get one", () => {
    for (const section of ["Repository: .", "Edit `tools/ops/run.sh`"]) {
      const e = errors(plan(workspace(), [section]).body)[0]!;
      expect(e.message, section).toContain("configuration repository");
      expect(e.message, section).toContain("open LiftOff");
      expect(e.candidates, section).not.toContain(".");
    }
  });

  it("a repository left out is accepted, with a notice", () => {
    const { body } = plan(workspace({ extra: "workspace:\n  exclude: [web]\n" }), ["Repository: web"], "--approve");
    expect(body.approvedValid).toBe(true);
    expect(body.warnings).toEqual([{ code: "repository-left-out", message: expect.stringContaining("web") }]);
  });

  it("changing the line makes an approved plan stale", () => {
    const root = workspace();
    expect(plan(root, ["Repository: api"], "--approve").body.approvedValid).toBe(true);
    const file = join(root, ".liftoff/plans/PROJ-1.md");
    writeFileSync(file, readFileSync(file, "utf8").replace("Repository: api", "Repository: web"));
    expect(again(root).body).toMatchObject({ stale: true, approvedValid: false });
  });

  it("a plan approved before it had the line is refused", () => {
    const root = workspace({ repos: [], rootRepo: true });
    expect(plan(root, ["no line"], "--approve").body.approvedValid).toBe(true);
    repoAt(root, "api");
    expect(errors(again(root).body)[0]!.section).toBe(1);
  });
});
