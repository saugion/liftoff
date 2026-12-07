import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startUi, type UiServer } from "../../ui/server.js";
import { FAKES, git, runDir, startJira, write, ROOT, type FakeJira } from "./world.js";

// The brain's raw sources live in the config root; a session started inside a repository does not read the root's
// settings, so the rule that keeps them read-only is copied into each repository, as a path that works from there.
vi.mock("../../src/cli/version.js", async (actual) => ({ ...(await actual<typeof import("../../src/cli/version.js")>()), INSTALLED_VERSION: "0.8.0" }));

const TOKEN = "rule-PAT-1a2b3c4d-do-not-leak";
const RULE = "Edit(//**/brain/raw/**)";
const PLANS = ["../.liftoff"];
const FILE = ".claude/settings.json";
let dir: string, jira: FakeJira;
const servers: UiServer[] = [];
const saved = { PATH: process.env.PATH, FAKE_KEYCHAIN_FILE: process.env.FAKE_KEYCHAIN_FILE, LIFTOFF_JIRA_TOKEN: process.env.LIFTOFF_JIRA_TOKEN };

beforeAll(async () => {
  dir = runDir("ui-workspace-brain-rule");
  process.env.PATH = `${FAKES}:${process.env.PATH}`;
  process.env.FAKE_KEYCHAIN_FILE = join(dir, "keychain");
  process.env.LIFTOFF_JIRA_TOKEN = TOKEN;
  jira = await startJira(dir, [TOKEN], { fresh: false });
});
afterAll(async () => {
  Object.assign(process.env, saved);
  for (const k of ["FAKE_KEYCHAIN_FILE", "LIFTOFF_JIRA_TOKEN"] as const) if (saved[k] === undefined) delete process.env[k];
  for (const s of servers) await s.close();
  await jira.close();
});

function workspace(name: string, files: { api?: Record<string, string> } = {}) {
  const root = join(dir, name);
  for (const r of ["api", "web"] as const) {
    write(root, `${r}/package.json`, JSON.stringify({ name: r }));
    for (const [f, text] of Object.entries((files as Record<string, Record<string, string>>)[r] ?? {})) write(join(root, r), f, text);
    git(dir, "init", "-q", "-b", "main", join(root, r));
  }
  return root;
}
async function setup(root: string, tl: Record<string, unknown>) {
  const ui = await startUi({
    root,
    page: readFileSync(join(ROOT, "ui", "page.html"), "utf8"),
    wizard: readFileSync(join(ROOT, "ui", "wizard.html"), "utf8"),
    assetsDir: join(ROOT, "plugin", "skills", "liftoff-init", "assets"),
  });
  servers.push(ui);
  const u = new URL(ui.url);
  const call = async (method: string, path: string, body?: unknown) =>
    (
      await fetch(u.origin + path, {
        method,
        headers: { "x-liftoff-token": u.searchParams.get("t")!, ...(body !== undefined && { "content-type": "application/json" }) },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      })
    ).json() as Promise<any>;
  expect(
    await call("POST", "/api/setup/po", { name: "Shop", url: jira.url, project: "PROJ", insecure: true, types: [{ name: "Story", template: "## Context\n" }] }),
  ).toMatchObject({ ok: true });
  const done = await call("POST", "/api/setup/tl", { modules: [], targets: ["claude-code"], ...tl });
  const apply = async (patch: Record<string, unknown> = {}) => call("POST", "/api/apply", { baseHash: (await call("GET", "/api/state")).hash, patch });
  return { call, done, apply };
}
const settings = (root: string, repo: string) => JSON.parse(readFileSync(join(root, repo, FILE), "utf8"));

describe("the brain's rule in each repository", () => {
  it("is added next to the plugin switch, once, and the server is not pre-approved", async () => {
    const root = workspace("on");
    const { done, apply } = await setup(root, { brain: "on" });
    expect(done).toMatchObject({ ok: true, notices: [] });
    for (const r of ["api", "web"]) {
      expect(settings(root, r).permissions).toEqual({ additionalDirectories: PLANS, deny: [RULE] });
      expect(settings(root, r).enabledPlugins["liftoff@liftoff"]).toBe(true);
    }
    for (const f of [FILE, `api/${FILE}`, `web/${FILE}`]) expect(readFileSync(join(root, f), "utf8")).not.toContain("enabledMcpjsonServers");
    const again = await apply();
    expect(again.written.filter((f: string) => f.startsWith("api/") || f.startsWith("web/"))).toEqual([]);
  });

  it("keeps the rules that were there", async () => {
    const root = workspace("keep", { api: { [FILE]: JSON.stringify({ permissions: { allow: ["Bash(ls)"], deny: ["Read(./x)"] } }) } });
    await setup(root, { brain: "on" });
    expect(settings(root, "api").permissions).toEqual({ allow: ["Bash(ls)"], additionalDirectories: PLANS, deny: ["Read(./x)", RULE] });
  });

  it("is not added without a brain", async () => {
    const root = workspace("off");
    await setup(root, { brain: "off" });
    expect(settings(root, "api").permissions).toEqual({ additionalDirectories: PLANS });
  });

  it("is added where the root has the rule: a root rule that was taken out is not copied", async () => {
    const root = workspace("removed");
    const { apply } = await setup(root, { brain: "off" });
    write(root, "liftoff.yaml", `${readFileSync(join(root, "liftoff.yaml"), "utf8")}brain: {}\n`);
    expect(await apply()).toMatchObject({ ok: true });
    expect(settings(root, "api").permissions.deny).toBeUndefined();
  });

  it("is not added in a repository left out", async () => {
    const root = workspace("excluded");
    await setup(root, { brain: "on", exclude: ["web"] });
    expect(settings(root, "api").permissions.deny).toEqual([RULE]);
    expect(existsSync(join(root, "web", ".claude"))).toBe(false);
  });

  it("names a settings file that cannot take it, and says so in the share list", async () => {
    const odd = JSON.stringify({ enabledPlugins: { "liftoff@liftoff": true }, permissions: { deny: "Read(./x)" } });
    const root = workspace("odd", { api: { [FILE]: odd } });
    const { done, call } = await setup(root, { brain: "on" });
    expect(done.byHand.map((b: any) => b.file)).toEqual([`api/${FILE}`]);
    expect(done.byHand[0].add.permissions).toEqual({ additionalDirectories: PLANS, deny: [RULE] });
    expect(readFileSync(join(root, "api", FILE), "utf8")).toBe(odd);
    const list = (await call("GET", "/api/setup")).onboarding as { repo: string; unread?: boolean }[];
    expect(list.find((e) => e.repo === "api")?.unread).toBe(true);
  });

  it("refuses a brain folder whose name would change what the rule denies", async () => {
    const root = workspace("glob");
    const { apply } = await setup(root, { brain: "off" });
    write(root, "liftoff.yaml", `${readFileSync(join(root, "liftoff.yaml"), "utf8")}brain: { dir: "br(a)*" }\n`);
    write(root, FILE, JSON.stringify({ ...settings(root, "."), permissions: { deny: ["Edit(/br(a)*/raw/**)"] } }));
    const done = await apply();
    expect(done.notices.join(" ")).toContain("br(a)*/raw");
    expect(settings(root, "api").permissions.deny).toBeUndefined();
  });
});

describe("the plans folder of the root, from each repository", () => {
  it("is opened next to what was there, once, and nothing more of the root", async () => {
    const root = workspace("dirs", { api: { [FILE]: JSON.stringify({ permissions: { additionalDirectories: ["../shared"] } }) } });
    const { apply } = await setup(root, { brain: "off" });
    expect(settings(root, "api").permissions).toEqual({ additionalDirectories: ["../shared", ...PLANS] });
    expect(settings(root, "web").permissions).toEqual({ additionalDirectories: PLANS });
    const again = await apply();
    expect(again.written.filter((f: string) => f.startsWith("api/") || f.startsWith("web/"))).toEqual([]);
    expect(JSON.parse(readFileSync(join(root, FILE), "utf8")).permissions?.additionalDirectories).toBeUndefined();
  });

  it("names a settings file that cannot take it", async () => {
    const odd = JSON.stringify({ enabledPlugins: { "liftoff@liftoff": true }, permissions: { additionalDirectories: "../shared" } });
    const root = workspace("dirs-odd", { api: { [FILE]: odd } });
    const { done, call } = await setup(root, { brain: "off" });
    expect(done.byHand.map((b: any) => b.file)).toEqual([`api/${FILE}`]);
    expect(done.byHand[0].add.permissions).toEqual({ additionalDirectories: PLANS });
    expect(readFileSync(join(root, "api", FILE), "utf8")).toBe(odd);
    const list = (await call("GET", "/api/setup")).onboarding as { repo: string; unread?: boolean }[];
    expect(list.find((e) => e.repo === "api")?.unread).toBe(true);
  });
});

describe("the guide's labels field", () => {
  it("says what the labels are for", () => {
    expect(readFileSync(join(ROOT, "ui", "wizard.html"), "utf8")).toContain("Labels added to every merge request. Comma separated, optional.");
  });
});

describe("both pages say what is written", () => {
  it.each(["page.html", "wizard.html"])("%s names the rule and how to turn a refused import back on", (file) => {
    const page = readFileSync(join(ROOT, "ui", file), "utf8");
    expect(page).toContain("keeps the brain's original sources read-only");
    expect(page).toContain("External CLAUDE.md includes");
    expect(page).toContain('work in this folder\'s <span class="mono">.liftoff</span>');
  });
});
