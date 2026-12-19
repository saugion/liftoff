import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

// The skills follow the open Agent Skills format (agentskills.io/specification), so other agents can load them.
// Rules copied from that page on 2026-12-19; re-read it before changing this file.
const ROOTS = [join("plugin", "skills"), join(".claude", "skills")];
const skills = ROOTS.flatMap((root) =>
  readdirSync(root)
    .filter((d) => existsSync(join(root, d, "SKILL.md")))
    .map((d) => ({ dir: join(root, d), folder: d })),
);
const KEYS = ["name", "description", "license", "compatibility", "metadata", "allowed-tools"];

const split = (text: string) => {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!m) throw new Error("no front matter");
  return { front: parse(m[1]!) as Record<string, unknown>, body: m[2]! };
};
const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? filesUnder(join(dir, f)) : [join(dir, f)]));

describe("the skills follow the Agent Skills format", () => {
  it("finds the six plugin skills and the repository's own", () => {
    expect(skills.map((s) => s.folder).sort()).toEqual([
      "liftoff-brain",
      "liftoff-build",
      "liftoff-connect",
      "liftoff-init",
      "liftoff-plan",
      "liftoff-ticket",
      "smoke-test",
    ]);
  });

  describe.each(skills)("$dir", ({ dir, folder }) => {
    const { front, body } = split(readFileSync(join(dir, "SKILL.md"), "utf8"));

    it("name: 1-64 characters, lowercase letters, digits and single hyphens, equal to the folder", () => {
      expect(front.name).toBe(folder);
      expect(String(front.name)).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(String(front.name).length).toBeLessThanOrEqual(64);
    });

    it("description: 1-1024 characters", () => {
      expect(typeof front.description).toBe("string");
      const d = String(front.description).trim();
      expect(d.length).toBeGreaterThan(0);
      expect(d.length).toBeLessThanOrEqual(1024);
    });

    it("only the keys of the format", () => {
      expect(Object.keys(front).filter((k) => !KEYS.includes(k))).toEqual([]);
      if (front.compatibility !== undefined) expect(String(front.compatibility).length).toBeLessThanOrEqual(500);
      if (front.metadata !== undefined) expect(Object.values(front.metadata as object).every((v) => typeof v === "string")).toBe(true);
    });

    it("the body is under 500 lines", () => {
      expect(body.split("\n").length).toBeLessThan(500);
    });

    it("every references/ or assets/ file it names exists, and references/ has no folders in it", () => {
      for (const m of body.matchAll(/(?:references|assets)\/[A-Za-z0-9_./-]+\.[a-z]+/g)) {
        // Paths inside a sentence about another skill's folder are not ours: only check what starts at this skill.
        if (body.slice(Math.max(0, m.index! - 2), m.index!).includes("/")) continue;
        expect(existsSync(join(dir, m[0])), m[0]).toBe(true);
      }
      if (existsSync(join(dir, "references")))
        for (const f of readdirSync(join(dir, "references"))) expect(statSync(join(dir, "references", f)).isFile(), f).toBe(true);
    });

    it("no reference file points at another reference file (one level deep)", () => {
      if (!existsSync(join(dir, "references"))) return;
      for (const f of filesUnder(join(dir, "references"))) {
        const text = readFileSync(f, "utf8");
        expect(text, f).not.toMatch(/\]\((?:\.\/)?references\//);
      }
    });
  });

  // Documented deviation, not a bug: the format describes `allowed-tools` as space-separated, but LiftOff's rules contain
  // spaces (`Bash(node "..." *)`), so a space-separated list would be ambiguous. Claude Code reads a comma-separated list.
  // Issue #40 asks to check what the real host accepts. Keep the rules in step with it before changing the separator.
  it("allowed-tools of the plugin skills is a comma-separated list of rules", () => {
    for (const s of skills.filter((x) => x.dir.startsWith("plugin"))) {
      const { front } = split(readFileSync(join(s.dir, "SKILL.md"), "utf8"));
      expect(String(front["allowed-tools"]), s.folder).toMatch(/^(?:Bash|Read)\(.+\)(?:, (?:Bash|Read)\(.+\))*$/);
    }
  });
});
