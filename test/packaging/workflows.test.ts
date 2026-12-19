import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";

const DIR = join(import.meta.dirname, "..", "..", ".github", "workflows");
const load = (name: string) => parse(readFileSync(join(DIR, name), "utf8")) as Record<string, any>;
const steps = (wf: Record<string, any>, job: string): any[] => wf.jobs[job].steps;
const runs = (wf: Record<string, any>, job: string): string[] =>
  steps(wf, job)
    .filter((s) => s.run)
    .map((s) => s.run as string);

// `git diff` ignores files that were never committed, and a release adds generated files.
const UNTRACKED = 'test -z "$(git status --porcelain -- plugin)"';

describe("workflows", () => {
  it("are exactly ci.yml, release.yml and release-check.yml", () => {
    expect(readdirSync(DIR).sort()).toEqual(["ci.yml", "release-check.yml", "release.yml"]);
  });

  it.each(["ci.yml", "release-check.yml", "release.yml"])("%s: every action is pinned to a commit", (name) => {
    const wf = load(name);
    for (const job of Object.values<any>(wf.jobs)) {
      for (const s of job.steps.filter((x: any) => x.uses)) expect(s.uses, s.uses).toMatch(/^actions\/[a-z-]+@[0-9a-f]{40}$/);
    }
  });
});

describe("read-only workflows", () => {
  it.each(["ci.yml", "release-check.yml"])("%s: read-only token", (name) => {
    expect(load(name).permissions).toEqual({ contents: "read" });
  });
});

describe("ci.yml", () => {
  const wf = load("ci.yml");

  it("runs on pull requests and on pushes to main", () => {
    expect(wf.on.pull_request).toBeDefined();
    expect(wf.on.push.branches).toEqual(["main"]);
  });

  it("tests on Node 24 and 26, on Linux (the authority for the byte-identical artifact)", () => {
    expect(wf.jobs.test["runs-on"]).toBe("ubuntu-latest");
    expect(wf.jobs.test.strategy.matrix.node).toEqual(["24", "26"]);
    expect(steps(wf, "test").find((s) => s.uses?.startsWith("actions/setup-node"))!.with["node-version"]).toBe("${{ matrix.node }}");
  });

  it("installs from the lockfile, then typechecks, lints, builds and tests, then checks the committed plugin files", () => {
    expect(runs(wf, "test")).toEqual(["npm ci", "npm run typecheck", "npm run lint", "npm run build", "npm test", "git diff --exit-code -- plugin", UNTRACKED]);
  });
});

describe("release.yml", () => {
  const wf = load("release.yml");

  it("runs by hand only, from main, with a version", () => {
    expect(Object.keys(wf.on)).toEqual(["workflow_dispatch"]);
    expect(wf.on.workflow_dispatch.inputs.version.required).toBe(true);
    expect(wf.jobs.release.if).toBe("github.ref == 'refs/heads/main'");
  });

  it("uses the release script, pushes main then the tag, and starts the release check on the tag", () => {
    const script = runs(wf, "release").join("\n");
    expect(script).toContain('npm run release "$VERSION"');
    expect(script.indexOf("git push origin main")).toBeLessThan(script.indexOf('git push origin "v${VERSION}"'));
    expect(script).toContain('gh workflow run release-check.yml --ref "v${VERSION}"');
  });
});

describe("release-check.yml", () => {
  const wf = load("release-check.yml");
  const script = runs(wf, "check").join("\n");

  it("runs only on v* tags", () => {
    expect(wf.on.push.tags).toEqual(["v*"]);
    expect(wf.on.push.branches).toBeUndefined();
  });

  it("checks that the tag, package.json and plugin.json name the same version", () => {
    expect(script).toContain("GITHUB_REF_NAME");
    expect(script).toContain("package.json");
    expect(script).toContain("plugin/.claude-plugin/plugin.json");
    expect(script).toMatch(/test "\$tag" = "\$pkg" && test "\$tag" = "\$plugin"/);
  });

  it("rebuilds from a clean install and compares with what is committed, then runs the tests", () => {
    expect(runs(wf, "check").slice(-5)).toEqual(["npm ci", "npm run build", "git diff --exit-code -- plugin", UNTRACKED, "npm test"]);
  });

  it("moves `stable` only after `check`, with the one write permission of the workflow, in that job only", () => {
    const job = wf.jobs.stable;
    expect(job.needs).toBe("check");
    expect(job.permissions).toEqual({ contents: "write" });
    expect(wf.permissions).toEqual({ contents: "read" }); // everything else stays read-only
    expect(wf.jobs.check.permissions).toBeUndefined();
    expect(Object.keys(wf.jobs).sort()).toEqual(["check", "stable"]);
  });

  it("moves `stable` to the tagged commit by fast-forward only, with no third-party action, and says the manual command when it cannot", () => {
    const run = runs(wf, "stable").join("\n");
    expect(steps(wf, "stable").some((s) => s.uses)).toBe(false);
    expect(run).toContain("commits/$GITHUB_REF_NAME");
    expect(run).toMatch(/-X PATCH .*git\/refs\/heads\/stable.*force=false/);
    expect(run).not.toMatch(/force=true|--force|push -f/);
    expect(run).toContain("git push origin '$GITHUB_REF_NAME^{}:refs/heads/stable'");
  });

  it("says how to delete a bad tag (a published tag is immutable, so it has to go before anyone pins it)", () => {
    expect(readFileSync(join(DIR, "release-check.yml"), "utf8")).toMatch(/git push origin :refs\/tags\/vX\.Y\.Z/);
  });
});
