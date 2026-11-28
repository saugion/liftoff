import { existsSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { Config } from "../config/index.js";
import { normalizeModulePath } from "../render/index.js";
import { repoFolders } from "./fsutil.js";
import { CONFIG_FILE } from "./validate.js";

// A "workspace": a folder holding the setup (the config root) with repositories directly below it. Files only: the CLI
// starts no process, so a repository is recognised by its `.git`.

// The name of the configuration repository, the root's own, in a plan's `Repository:` line.
export const ROOT_REPOSITORY = ".";
// What a section that changes nothing says there: reading, checking, notes under .liftoff/. A folder of that name wins.
export const NO_REPOSITORY = "none";

// The folders .gitmodules lists: they are part of the root's repository, not repositories of the workspace.
function submodules(root: string): Set<string> {
  let text = "";
  try {
    text = readFileSync(join(root, ".gitmodules"), "utf8");
  } catch {
    // none
  }
  return new Set([...text.matchAll(/^[ \t]*path[ \t]*=[ \t]*(?:"([^"\r\n]*)"|([^#;\r\n]*))/gm)].map((m) => (m[1] ?? m[2]!).trim().replace(/^\.\/|\/+$/g, "")));
}

// The repositories of the workspace: a `.git` of their own directly below the root, no submodule, not left out.
export function workspaceRepos(root: string, exclude: string[] = []): string[] {
  const not = new Set([...submodules(root), ...exclude]);
  return repoFolders(root).filter((f) => !not.has(f));
}

// The setup one level up, for a command started inside a repository of a workspace. Never further up, and never when the
// folder has a setup of its own. Real paths: a link counts as the folder it leads to.
export function parentRoot(start: string): string | undefined {
  const repo = realpathSync(start);
  const root = dirname(repo);
  if (existsSync(join(repo, CONFIG_FILE)) || !existsSync(join(root, CONFIG_FILE))) return undefined;
  return workspaceRepos(root).includes(basename(repo)) ? root : undefined;
}

export interface WorkspaceInfo {
  repositories: { folder: string; leftOut: boolean }[];
  rootRepository: boolean; // the root has a `.git` of its own: the configuration repository
  modules: { id: string; path: string; repository: string | null }[];
}

// Undefined for a monorepo. A repository counts when it is not left out or holds a module, so that a stray clone listed
// in `workspace.exclude` turns nothing into a workspace.
export function workspaceInfo(root: string, config: Config): WorkspaceInfo | undefined {
  const folders = workspaceRepos(root);
  const leftOut = new Set(config.workspace?.exclude);
  const rootRepository = existsSync(join(root, ".git"));
  const modules = (config.modules?.items ?? []).map(({ id, path }) => {
    const normal = normalizeModulePath(path);
    const top = normal.split("/")[0]!;
    return { id, path: normal, repository: folders.includes(top) ? top : rootRepository ? ROOT_REPOSITORY : null };
  });
  if (!folders.some((f) => !leftOut.has(f) || modules.some((m) => m.repository === f))) return undefined;
  return { repositories: folders.map((folder) => ({ folder, leftOut: leftOut.has(folder) })), rootRepository, modules };
}
