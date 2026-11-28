import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { run } from "../../src/cli/main.js";
import { tempDir } from "../helpers.js";
import { CONFIG } from "./helpers.js";

export const put = (dir: string, rel: string, text: string) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), text);
};
export const repoAt = (dir: string, ...rel: string[]) => rel.forEach((r) => mkdirSync(join(dir, r, ".git"), { recursive: true }));

export const MODULES = `modules:
  items:
    - { id: api, path: api }
    - { id: web, path: web/app }
    - { id: ops, path: tools/ops }
`;

// A folder that holds the setup, with two repositories directly below it.
export function workspace(o: { extra?: string; rootRepo?: boolean; repos?: string[] } = {}): string {
  const root = realpathSync(tempDir());
  // `workspace.exclude` needs the release that brings it: the tests that use it mock the installed version.
  const config = o.extra?.includes("workspace:") ? CONFIG.replace('version: "0.2"', 'version: "0.8"') : CONFIG;
  writeFileSync(join(root, "liftoff.yaml"), config + MODULES + (o.extra ?? ""));
  repoAt(root, ...(o.repos ?? ["api", "web"]), ...(o.rootRepo ? ["."] : []));
  return root;
}

export const cliFrom = (cwd: string, args: string[]) => {
  const r = run(args, cwd);
  return { exitCode: r.exitCode, body: JSON.parse(r.stdout) as Record<string, any> };
};

export const planText = (sections: string[]) =>
  `---\nticket: PROJ-1\nstatus: draft\n---\n# Plan: PROJ-1\n\n${sections.map((s, i) => `## ${i + 1}. Part ${i + 1}\n${s}\n- [ ] do it\n`).join("\n")}`;
