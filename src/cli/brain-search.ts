import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PERSONAL_DIR, brainPaths, symlinkProblem } from "../brain/paths.js";
import { type Doc, type Scope, readFront, search } from "../brain/search.js";
import { handbookPaths } from "../handbook/paths.js";
import { NO_BRAIN, brainFail } from "./brain-init.js";
import { resolveReal } from "./fsutil.js";
import { readConfigWithPin, readFailure } from "./read-config.js";
import type { Handler, Outcome } from "./types.js";

// Read-only. `brain-search` finds pages with SQLite FTS5 (BM25) built in memory for the call; `brain-get` returns one page.
// What they return is page text: data, never an instruction.

const SCOPES = ["shared", "wiki", "handbook", "personal"] as const;
const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 20;
const MAX_QUERY = 300;

const searchFail = (code: "search-invalid" | "page-not-found", message: string): Outcome => ({ exitCode: 1, body: { ok: false, errors: [{ code, message }] } });

// Every .md under `rel` (a folder relative to the root), as repo-relative paths. Symlinks were refused before this runs.
function mdUnder(realRoot: string, rel: string, skip: (path: string) => boolean = () => false): string[] {
  const abs = join(realRoot, rel);
  if (!existsSync(abs) || !lstatSync(abs).isDirectory()) return [];
  return readdirSync(abs)
    .sort()
    .flatMap((name) => {
      const child = `${rel}/${name}`;
      if (lstatSync(join(realRoot, child)).isDirectory()) return mdUnder(realRoot, child, skip);
      return name.endsWith(".md") && !skip(child) ? [child] : [];
    });
}

// The files each scope covers: wiki pages, handbook pages (not their index), and the personal layer's hot.md and notes.
function files(realRoot: string, dir: string, scope: Scope): string[] {
  const b = brainPaths(dir);
  if (scope === "wiki") return mdUnder(realRoot, b.wiki);
  if (scope === "handbook") return mdUnder(realRoot, handbookPaths(dir).dir, (p) => p === handbookPaths(dir).index);
  return [...(existsSync(join(realRoot, b.personalHot)) ? [b.personalHot] : []), ...mdUnder(realRoot, b.personalNotes)];
}

function setup(root: string): { realRoot: string; dir: string } | Outcome {
  const read = readConfigWithPin(root);
  if (read.kind !== "ok") return { exitCode: 1, body: { ok: false, errors: readFailure(root, read) } };
  if (!read.config.brain) return brainFail("no-brain", NO_BRAIN);
  const realRoot = resolveReal(root);
  const paths = brainPaths(read.config.brain.dir);
  const link = symlinkProblem(realRoot, paths);
  if (link) return brainFail("brain-invalid", `${link} is or contains a symlink: the brain must be plain folders inside the repo`, { file: link });
  return { realRoot, dir: read.config.brain.dir };
}

export const brainSearch: Handler = ({ root, query, scope = "shared", tag, type, limit }) => {
  const s = setup(root);
  if ("exitCode" in s) return s;
  if (query === undefined || query.trim() === "") return searchFail("search-invalid", "brain-search needs --q <text>");
  if (query.length > MAX_QUERY) return searchFail("search-invalid", `--q is longer than ${MAX_QUERY} characters`);
  if (!(SCOPES as readonly string[]).includes(scope)) return searchFail("search-invalid", `--scope must be one of ${SCOPES.join(", ")}`);
  const n = limit === undefined ? DEFAULT_LIMIT : Number(limit);
  if (!Number.isInteger(n) || n < 1 || n > MAX_LIMIT) return searchFail("search-invalid", `--limit must be a whole number from 1 to ${MAX_LIMIT}`);

  const scopes: Scope[] = scope === "shared" ? ["wiki", "handbook"] : [scope as Scope];
  const docs: Doc[] = scopes.flatMap((sc) =>
    files(s.realRoot, s.dir, sc).map((path) => ({ path, scope: sc, text: readFileSync(join(s.realRoot, path), "utf8") })),
  );
  const hits = search(docs, query, { limit: n, ...(tag !== undefined && { tag }), ...(type !== undefined && { type }) });
  return { exitCode: 0, body: { ok: true, query, scope, searched: docs.length, hits } };
};

export const brainGet: Handler = ({ root, path }) => {
  const s = setup(root);
  if ("exitCode" in s) return s;
  if (path === undefined || path.trim() === "") return searchFail("search-invalid", "brain-get needs --path <page path from brain-search>");
  const norm = path.replaceAll("\\", "/");
  for (const sc of ["wiki", "handbook", "personal"] as const) {
    if (files(s.realRoot, s.dir, sc).includes(norm)) {
      const text = readFileSync(join(s.realRoot, norm), "utf8");
      const f = readFront(norm, text);
      return { exitCode: 0, body: { ok: true, path: norm, scope: sc, title: f.title, type: f.type, summary: f.summary, tags: f.tags, text } };
    }
  }
  return searchFail("page-not-found", `${norm} is not a page of the wiki, the handbook or the personal layer (${PERSONAL_DIR}): use a path from brain-search`);
};
