import { parse } from "yaml";

// Search over the brain's Markdown with SQLite FTS5 (BM25). The index is built in memory for each call from the files and
// thrown away: there is nothing to commit, to keep in step or to delete. Pure apart from loading node:sqlite.

export type Scope = "wiki" | "handbook" | "personal";
export interface Doc {
  path: string; // relative to the repo root, forward slashes
  scope: Scope;
  text: string;
}
export interface Hit {
  path: string;
  scope: Scope;
  type: string;
  title: string;
  summary: string;
  tags: string[];
  score: number; // higher is better
  snippet: string;
}
export interface Front {
  title: string;
  type: string;
  summary: string;
  tags: string[];
  body: string;
}

// Lenient on purpose: a page whose front matter the checker rejects is still findable (brain-check reports it).
export function readFront(path: string, text: string): Front {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(clean);
  let raw: Record<string, unknown> = {};
  let body = clean;
  if (m) {
    body = m[2]!;
    try {
      const v = parse(m[1]!) as unknown;
      if (v !== null && typeof v === "object" && !Array.isArray(v)) raw = v as Record<string, unknown>;
    } catch {
      // not YAML: treated as no front matter
    }
  }
  const str = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
  const heading = /^#\s+(.+)$/m.exec(body)?.[1];
  const base = path.split("/").pop()!.replace(/\.md$/, "");
  return {
    title: str(raw.title) || str(heading) || base,
    type: str(raw.type),
    summary: str(raw.summary),
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === "string") : [],
    body,
  };
}

// "how long do reset links last?" -> "reset"* OR "links"* ... Only letters and digits survive, so no query can inject FTS syntax.
export function ftsQuery(q: string): string | undefined {
  const words = [...new Set(q.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])].slice(0, 24);
  if (words.length === 0) return undefined;
  return words.map((w) => (w.length >= 4 ? `"${w}"*` : `"${w}"`)).join(" OR ");
}

export function search(docs: Doc[], query: string, opts: { limit: number; tag?: string; type?: string }): Hit[] {
  const match = ftsQuery(query);
  if (match === undefined) return [];
  const sqlite = process.getBuiltinModule("node:sqlite");
  const db = new sqlite.DatabaseSync(":memory:");
  try {
    db.exec("create table meta(id integer primary key, path text, scope text, type text, title text, summary text, tags text)");
    db.exec("create virtual table d using fts5(title, summary, tags, body, tokenize = 'unicode61 remove_diacritics 2')");
    const putMeta = db.prepare("insert into meta values (?, ?, ?, ?, ?, ?, ?)");
    const putFts = db.prepare("insert into d(rowid, title, summary, tags, body) values (?, ?, ?, ?, ?)");
    docs.forEach((doc, i) => {
      const f = readFront(doc.path, doc.text);
      if (opts.tag !== undefined && !f.tags.includes(opts.tag)) return;
      if (opts.type !== undefined && f.type !== opts.type) return;
      putMeta.run(i + 1, doc.path, doc.scope, f.type, f.title, f.summary, JSON.stringify(f.tags));
      putFts.run(i + 1, f.title, f.summary, f.tags.join(" "), f.body);
    });
    // Title and summary count more than the body; bm25() is lower for a better match, so the score is its negative.
    const rows = db
      .prepare(
        `select m.path, m.scope, m.type, m.title, m.summary, m.tags, -bm25(d, 6.0, 4.0, 3.0, 1.0) as score,
                snippet(d, 3, '[', ']', '...', 14) as snippet
         from d join meta m on m.id = d.rowid where d match ? order by bm25(d, 6.0, 4.0, 3.0, 1.0), m.path limit ?`,
      )
      .all(match, opts.limit) as { path: string; scope: Scope; type: string; title: string; summary: string; tags: string; score: number; snippet: string }[];
    return rows.map((r) => ({
      ...r,
      tags: JSON.parse(r.tags) as string[],
      score: Math.round(r.score * 1000) / 1000,
      snippet: r.snippet.replace(/\s+/g, " ").trim(),
    }));
  } finally {
    db.close();
  }
}
