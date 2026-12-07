import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { buildBundle } from "../scripts/build.mjs";

// realpath: on macOS tmpdir() is under /var, which resolves to /private/var.
export const tempDir = (prefix = "liftoff-test-") => realpathSync(mkdtempSync(join(tmpdir(), prefix)));

export async function buildTempBundle(): Promise<{ dir: string; file: string }> {
  const dir = tempDir("liftoff-bundle-");
  const file = join(dir, "liftoff.mjs");
  await buildBundle(file);
  return { dir, file };
}

export function runBundle(file: string, args: string[], cwd?: string) {
  const r = spawnSync(process.execPath, [file, ...args], { cwd, encoding: "utf8" });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

// What makes a test's git independent of the machine it runs on: the developer's global and system git config (a
// `push.negotiate`, a signing key, hooks) never apply. Identity comes from the GIT_AUTHOR_* / GIT_COMMITTER_* variables.
export const GIT_ISOLATION = { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } as const;
