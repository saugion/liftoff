import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { MODULES, cliFrom, put, workspace } from "./workspace-fixture.js";

vi.mock("../../src/cli/version.js", async (actual) => ({ ...(await actual<typeof import("../../src/cli/version.js")>()), INSTALLED_VERSION: "0.8.0" }));

const TPL = ".gitlab/merge_request_templates/Default.md";
const TICKET = JSON.stringify({ key: "PROJ-1", summary: "Add it", issue_type: { name: "Story" }, description: "x" });
const parse = (root: string) => {
  put(root, "t.json", TICKET);
  return cliFrom(root, ["parse-ticket", "--file", "t.json"]).body;
};
const entry = (body: Record<string, any>, name: string) => (body.build.repositories as Record<string, any>[]).find((r) => r.name === name)!;

describe("parse-ticket: one build entry for each repository of a workspace", () => {
  it("lists every repository, and '.' only when the root has a .git", () => {
    expect(parse(workspace()).build.repositories.map((r: any) => r.name)).toEqual(["api", "web"]);
    expect(parse(workspace({ rootRepo: true })).build.repositories.map((r: any) => r.name)).toEqual(["api", "web", "."]);
  });

  it("a repository left out is listed too: the plan may change it", () => {
    expect(parse(workspace({ extra: "workspace:\n  exclude: [web]\n" })).build.repositories.map((r: any) => r.name)).toEqual(["api", "web"]);
  });

  it("names the folder, the description file of its own and a command that runs there, from anywhere", () => {
    const root = workspace({ rootRepo: true });
    const body = parse(root);
    const api = entry(body, "api");
    expect(api.path).toBe(join(root, "api"));
    expect(api.mrDescriptionFile).toBe(".liftoff/plans/PROJ-1.api.mr.md");
    expect(api.mrCreate).toBe(
      `cd '${join(root, "api")}' && glab mr create --source-branch 'feature/PROJ-1-add-it' --target-branch 'main' --title 'PROJ-1: Add it' --description-file '${join(root, ".liftoff/plans/PROJ-1.api.mr.md")}' --label 'backend' --reviewer 'alice' --yes`,
    );
    const own = entry(body, ".");
    expect(own.path).toBe(root);
    expect(own.mrDescriptionFile).toBe(".liftoff/plans/PROJ-1.mr.md");
    expect(own.mrCreate).toContain(`cd '${root}' && glab mr create `);
    expect(own.mrCreate).toContain(`--description-file '${join(root, ".liftoff/plans/PROJ-1.mr.md")}'`);
  });

  it("a folder name with spaces keeps its name and is quoted", () => {
    const root = workspace({ repos: ["my api"] });
    const e = entry(parse(root), "my api");
    expect(e.mrDescriptionFile).toBe(".liftoff/plans/PROJ-1.my api.mr.md");
    expect(e.mrCreate).toContain(`cd '${join(root, "my api")}' && `);
    expect(e.mrCreate).toContain(`'${join(root, ".liftoff/plans/PROJ-1.my api.mr.md")}'`);
  });

  it("takes each repository's template, then the root's, and warns once naming those with neither", () => {
    const root = workspace({ repos: ["api", "web", "ops"] });
    put(root, `api/${TPL}`, "# api");
    const none = parse(root);
    expect(entry(none, "api").mrTemplate).toBe(join(root, "api", TPL));
    expect(entry(none, "web").mrTemplate).toBeNull();
    const missing = none.warnings.filter((w: any) => w.code === "mr-template-missing");
    expect(missing).toHaveLength(1);
    expect(missing[0].message).toContain("ops, web");
    expect(missing[0].message).not.toContain("api");

    put(root, TPL, "# shared");
    const shared = parse(root);
    expect(entry(shared, "api").mrTemplate).toBe(join(root, "api", TPL));
    expect(entry(shared, "web").mrTemplate).toBe(join(root, TPL));
    expect(shared.warnings.map((w: any) => w.code)).not.toContain("mr-template-missing");
  });

  it("the build block stays as it was", () => {
    const root = workspace();
    const { build } = parse(root);
    expect(build.mrDescriptionFile).toBe(".liftoff/plans/PROJ-1.mr.md");
    expect(build.mrTemplate).toBe(TPL);
    expect(build.mrCreate.startsWith("glab mr create ")).toBe(true);
  });

  it("a monorepo has no repositories list", () => {
    const root = workspace({ repos: [], rootRepo: true });
    expect(parse(root).build).not.toHaveProperty("repositories");
  });
});

describe("the contract the Build skill relies on in a workspace", () => {
  const parsed = parse(workspace({ rootRepo: true }));
  it.each(["name", "path", "mrTemplate", "mrDescriptionFile", "mrCreate"])("build.repositories[].%s", (key) => {
    expect(parsed.build.repositories[0]).toHaveProperty(key);
  });
});

describe("without a code host", () => {
  it("there is no command and no template", () => {
    const root = workspace();
    const file = join(root, "liftoff.yaml");
    const config = readFileSync(file, "utf8");
    writeFileSync(file, config.slice(0, config.indexOf("codeHost:")) + MODULES);
    for (const e of parse(root).build.repositories) expect(e).toMatchObject({ mrTemplate: null, mrCreate: null });
  });
});
