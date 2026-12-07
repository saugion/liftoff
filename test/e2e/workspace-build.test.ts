// Build across two repositories as a scripted engineer-agent would run it: the shipped CLI bundle, a configuration
// repository holding two code repositories and one the plan leaves alone, bare remotes and a fake glab. The skill's
// words are not under test here; what is: that what the CLI hands over, and the git commands the skill relies on,
// work when executed for real.
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { configIgnore, letIn } from "../../ui/workspace.js";
import { config } from "./config.js";
import { baseEnv, git, liftoff, runDir, sh, write } from "./world.js";

const KEY = "PROJ-123";
const REPOS = ["api", "web", "docs"];
let dir: string, root: string, elsewhere: string, env: Record<string, string>;
const repo = (name: string) => join(root, name);
const remote = (name: string) => join(dir, `${name}.git`);
const parsed = () => liftoff(root, ["parse-ticket", "--file", `.liftoff/tmp/${KEY}.json`]).body;
const entries = () => (parsed().build.repositories as Record<string, any>[]).filter((r) => plan().workspace.changed.includes(r.name));
const plan = () => liftoff(root, ["plan", "--key", KEY]).body;
const branches = (name: string) => git(repo(name), "branch", "--format=%(refname:short)");

beforeAll(() => {
  dir = runDir("workspace-build");
  root = join(dir, "shop");
  elsewhere = join(dir, "elsewhere");
  write(elsewhere, "keep", "");
  for (const name of REPOS) {
    git(dir, "init", "-q", "--bare", "-b", "main", remote(name));
    write(root, `${name}/README.md`, `${name}\n`);
    git(repo(name), "init", "-q", "-b", "main");
    git(repo(name), "add", "-A");
    git(repo(name), "commit", "-qm", "init");
    git(repo(name), "remote", "add", "origin", remote(name));
    git(repo(name), "push", "-q", "-u", "origin", "main");
  }
  write(
    root,
    "liftoff.yaml",
    config("https://127.0.0.1:1").replace(/    - \{ id: backend.*\n/, "    - { id: api, path: api }\n    - { id: web, path: web }\n"),
  );
  write(root, "AGENTS.md", "# Rules\n");
  write(root, "CONSTRAINTS.md", "# Constraints\n");
  write(root, "api/.gitlab/merge_request_templates/Default.md", "## api template\n");
  git(repo("api"), "add", "-A");
  git(repo("api"), "commit", "-qm", "template");
  git(repo("api"), "push", "-q");
  git(root, "init", "-q", "-b", "main");
  writeFileSync(
    join(root, ".gitignore"),
    configIgnore(
      "",
      REPOS.map((path) => ({ path })),
      { files: [], brain: "brain", keepOut: [] },
    ),
  );
  git(root, "add", "-A");
  git(root, "commit", "-qm", "init");
  env = baseEnv(dir, { FAKE_GLAB_LOG: join(dir, "glab.log") });
  write(root, ".liftoff/.gitignore", "*\n");
  write(root, `.liftoff/tmp/${KEY}.json`, JSON.stringify({ key: KEY, summary: "Add login", issue_type: { name: "Story" }, description: "x" }));
  write(
    root,
    `.liftoff/plans/${KEY}.md`,
    `---\nticket: ${KEY}\nstatus: draft\n---\n# Plan\n\n## 1. Endpoint\nRepository: api\n- [ ] create login.txt\n\n## 2. Form\nRepository: web\n- [ ] create form.txt\n\n## 3. Check\nRepository: none\n- [ ] read both\n`,
  );
  expect(liftoff(root, ["plan", "--key", KEY, "--approve"]).body).toMatchObject({ approvedValid: true });
});

describe("two repositories, one ticket", () => {
  it("the CLI hands over one entry for each repository the plan changes, with one branch name", () => {
    expect(plan().workspace.changed).toEqual(["api", "web"]);
    expect(entries().map((e) => e.name)).toEqual(["api", "web"]);
    expect(entries().map((e) => e.mrTemplate)).toEqual([join(repo("api"), ".gitlab/merge_request_templates/Default.md"), null]);
    expect(
      parsed()
        .warnings.map((w: any) => w.message)
        .join(),
    ).toContain("web");
  });

  it("each section's commit lands in its repository; the others have no branch and no commit", () => {
    const { branch } = parsed().build;
    const before = [git(root, "rev-parse", "HEAD"), git(repo("docs"), "rev-parse", "HEAD")];
    for (const [n, name, file, title] of [
      [1, "api", "login.txt", "Endpoint"],
      [2, "web", "form.txt", "Form"],
    ] as const) {
      git(repo(name), "switch", "-q", "-c", branch);
      write(repo(name), file, `${file}\n`);
      git(repo(name), "add", "--", file);
      git(repo(name), "commit", "-qm", `${KEY}: section ${n}, ${title}`);
    }
    for (const name of ["api", "web"]) expect(branches(name).split("\n").sort()).toEqual([branch, "main"].sort());
    expect(git(repo("api"), "log", "--format=%s", `origin/main..${branch}`)).toBe(`${KEY}: section 1, Endpoint`);
    expect(git(repo("web"), "log", "--format=%s", `origin/main..${branch}`)).toBe(`${KEY}: section 2, Form`);
    expect(branches("docs")).toBe("main");
    expect(git(repo("docs"), "status", "--porcelain")).toBe("");
    expect(git(root, "status", "--porcelain")).toBe("");
    expect([git(root, "rev-parse", "HEAD"), git(repo("docs"), "rev-parse", "HEAD")]).toEqual(before);
  });

  it("a push the second server refuses leaves the first pushed, and git says which is which", () => {
    const { branch } = parsed().build;
    const hook = join(remote("web"), "hooks", "pre-receive");
    writeFileSync(hook, "#!/bin/sh\necho 'branch name refused' >&2\nexit 1\n");
    chmodSync(hook, 0o755);
    git(repo("api"), "push", "-q", "-u", "origin", branch);
    expect(() => git(repo("web"), "push", "-q", "-u", "origin", branch)).toThrow(/branch name refused/);
    expect(git(repo("api"), "ls-remote", "origin", `refs/heads/${branch}`).split("\t")[0]).toBe(git(repo("api"), "rev-parse", branch));
    expect(git(repo("web"), "ls-remote", "origin", `refs/heads/${branch}`)).toBe("");
    writeFileSync(hook, "#!/bin/sh\nexit 0\n");
    git(repo("web"), "push", "-q", "-u", "origin", branch);
  });

  it("each merge request command, run as printed from an unrelated folder, runs in its repository with its description", () => {
    for (const e of entries()) write(root, e.mrDescriptionFile, `## ${e.name}\n`);
    for (const e of entries()) {
      const r = sh(e.mrCreate, elsewhere, env);
      expect(r.status, r.stderr).toBe(0);
      expect(readFileSync(`${env.FAKE_GLAB_LOG}.cwd`, "utf8").trim().split("\n").at(-1)).toBe(e.path);
      expect(readFileSync(`${env.FAKE_GLAB_LOG}.description`, "utf8")).toBe(`## ${e.name}\n`);
    }
    expect(existsSync(join(elsewhere, ".liftoff"))).toBe(false);
  });
});

describe("the configuration repository keeps out what its .gitignore does not list", () => {
  // `check-ignore -q` is what the skill reads: exit 0 ignored, 1 let in.
  const ignored = (file: string) => sh(`git -C '${root}' check-ignore -q -- '${file}'`, root, env).status;

  it("a new file is ignored, and the clean-tree check does not show it", () => {
    write(root, "notes/new.md", "n\n");
    write(root, "CONSTRAINTS.md", "# Constraints\n- one\n");
    expect(ignored("notes/new.md")).toBe(0);
    expect(ignored("CONSTRAINTS.md")).toBe(1);
    expect(git(root, "status", "--porcelain")).toBe("M CONSTRAINTS.md");
  });

  it("the lines the setup uses to let a file in are enough", () => {
    writeFileSync(join(root, ".gitignore"), `${readFileSync(join(root, ".gitignore"), "utf8")}${letIn("notes/new.md", ["notes"]).join("\n")}\n`);
    expect(ignored("notes/new.md")).toBe(1);
    git(root, "add", "--", ".gitignore", "notes/new.md");
  });
});
