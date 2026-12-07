import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createPanel } from "../../ui/setup.js";
import { tempDir } from "../helpers.js";

// The panel's logic without the HTTP server: a folder in, the same answers the routes send out.
const ASSETS = join("plugin", "skills", "liftoff-init", "assets");

describe("control panel logic (no server)", () => {
  it("reports an empty folder as having no liftoff.yaml", () => {
    const panel = createPanel({ root: tempDir("liftoff-panel-") });
    const state = panel.state();
    expect(state).toMatchObject({ ok: true, exists: false, hash: "", config: null, errors: [] });
  });

  it("previews a patch without writing it", () => {
    const root = tempDir("liftoff-panel-");
    const panel = createPanel({ root });
    const { yaml, errors } = panel.preview({ project: { name: "Shop" } });
    expect(yaml).toContain("name: Shop");
    expect(errors).toBeInstanceOf(Array);
    expect(() => readFileSync(join(root, "liftoff.yaml"))).toThrow();
  });

  it("refuses a patch that is not an object", () => {
    const panel = createPanel({ root: tempDir("liftoff-panel-") });
    expect(panel.preview([]).errors).toEqual([{ path: "", message: "patch must be an object" }]);
  });

  it("refuses to apply on top of a file that changed since the page loaded", () => {
    const root = tempDir("liftoff-panel-");
    writeFileSync(join(root, "liftoff.yaml"), 'liftoff: 1\nplugin:\n  version: "0.9"\n');
    const [status, body] = createPanel({ root }).apply({ baseHash: "stale", patch: {} });
    expect(status).toBe(409);
    expect(body).toMatchObject({ ok: false, code: "changed-on-disk" });
  });

  it("asks the product owner for what is missing, before writing anything", () => {
    const root = tempDir("liftoff-panel-");
    const [status, body] = createPanel({ root, assetsDir: ASSETS }).poSetup({ name: "Shop" });
    expect(status).toBe(422);
    expect(body).toMatchObject({ ok: false, code: "input-invalid" });
    expect(() => readFileSync(join(root, "liftoff.yaml"))).toThrow();
  });

  it("refuses a module folder that is a file", () => {
    const root = tempDir("liftoff-panel-");
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "api"), "not a folder");
    const [status, body] = createPanel({ root, assetsDir: ASSETS }).tlSetup({ targets: ["claude-code"], modules: [{ id: "api", path: "api" }] });
    expect(status).toBe(422);
    expect(body).toMatchObject({ code: "input-invalid" });
  });
});
