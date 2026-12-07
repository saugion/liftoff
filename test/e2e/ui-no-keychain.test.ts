import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startUi, type UiServer } from "../../ui/server.js";
import { runDir, write, ROOT } from "./world.js";
import { openPanel } from "./page-driver.js";

// On Linux and Windows there is no keychain: the pages say that LIFTOFF_JIRA_TOKEN is the way, and ask for nothing.
let dir: string, ui: UiServer;
const real = Object.getOwnPropertyDescriptor(process, "platform")!;
const saved = process.env.LIFTOFF_JIRA_TOKEN;

beforeAll(async () => {
  dir = runDir("ui-no-keychain");
  Object.defineProperty(process, "platform", { value: "linux" });
  delete process.env.LIFTOFF_JIRA_TOKEN;
  write(dir, "api/package.json", JSON.stringify({ name: "api" }));
  ui = await startUi({
    root: dir,
    page: readFileSync(join(ROOT, "ui", "page.html"), "utf8"),
    wizard: readFileSync(join(ROOT, "ui", "wizard.html"), "utf8"),
    assetsDir: join(ROOT, "plugin", "skills", "liftoff-init", "assets"),
  });
});
afterAll(async () => {
  Object.defineProperty(process, "platform", real);
  if (saved !== undefined) process.env.LIFTOFF_JIRA_TOKEN = saved;
  await ui.close();
});

describe("a computer without a keychain", () => {
  it("the state says so", async () => {
    const u = new URL(ui.url);
    const s = JSON.parse(await (await fetch(u.origin + "/api/state", { headers: { "x-liftoff-token": u.searchParams.get("t")! } })).text());
    expect(s.keychain).toBe(false);
    expect(s.tokenInEnv).toBe(false);
  });

  it("the control panel says to set LIFTOFF_JIRA_TOKEN and shows no token field", async () => {
    const p = await openPanel(join(ROOT, "ui", "page.html"), ui.url);
    await p.press('data-s="3"');
    expect(p.text).toContain("This computer has no keychain for LiftOff");
    expect(p.text).toContain("LIFTOFF_JIRA_TOKEN");
    expect(p.html).not.toContain('type="password"');
  });
});
