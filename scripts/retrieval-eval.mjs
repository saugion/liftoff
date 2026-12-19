#!/usr/bin/env node
// Measures how often a search finds the page that answers a real question (hit@k). Not part of the plugin.
// Usage: node scripts/retrieval-eval.mjs <questions.json> <brain dir> [--k 3] [--cmd "<command with {q}>"]
// questions.json: [{ "q": "how long does a reset link last?", "pages": ["wiki/learnings/password-reset.md"], "paraphrase": true }]
// Without --cmd it scores the built-in BM25 over the .md files under <brain dir>/wiki. With --cmd the command is run with
// {q} replaced by the question (shell-quoted) and must print one page path per line, best first, relative to <brain dir>.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const words = (s) => s.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];

export function bm25(docs, query, k1 = 1.2, b = 0.75) {
  const toks = docs.map((d) => words(d.text));
  const avg = toks.reduce((n, t) => n + t.length, 0) / Math.max(1, toks.length);
  const df = new Map();
  for (const t of toks) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1);
  return docs
    .map((d, i) => {
      const tf = new Map();
      for (const w of toks[i]) tf.set(w, (tf.get(w) ?? 0) + 1);
      let score = 0;
      for (const w of new Set(words(query))) {
        const f = tf.get(w) ?? 0;
        if (f === 0) continue;
        const idf = Math.log(1 + (docs.length - df.get(w) + 0.5) / (df.get(w) + 0.5));
        score += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * toks[i].length) / avg));
      }
      return { path: d.path, score };
    })
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score || (x.path < y.path ? -1 : 1))
    .map((r) => r.path);
}

const mdFiles = (dir) =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? mdFiles(join(dir, f)) : f.endsWith(".md") ? [join(dir, f)] : []));

export function evaluate(questions, search, k) {
  const rows = questions.map((q) => {
    const top = search(q.q).slice(0, k);
    return { q: q.q, paraphrase: q.paraphrase === true, hit: q.pages.some((p) => top.includes(p)), top };
  });
  const rate = (r) => (r.length === 0 ? null : r.filter((x) => x.hit).length / r.length);
  return { k, total: rows.length, hit: rate(rows), plain: rate(rows.filter((r) => !r.paraphrase)), paraphrased: rate(rows.filter((r) => r.paraphrase)), rows };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : undefined);
  const k = Number(opt("--k") ?? 3);
  const cmd = opt("--cmd");
  const [file, brain] = args;
  if (!file || !brain) {
    console.error('usage: retrieval-eval.mjs <questions.json> <brain dir> [--k 3] [--cmd "<command with {q}>"]');
    process.exit(2);
  }
  const questions = JSON.parse(readFileSync(file, "utf8"));
  const docs = mdFiles(join(brain, "wiki")).map((f) => ({ path: relative(brain, f).split("\\").join("/"), text: readFileSync(f, "utf8") }));
  const search = cmd
    ? (q) =>
        execFileSync("sh", ["-c", cmd.replaceAll("{q}", `'${q.replaceAll("'", "'\\''")}'`)], { cwd: brain, encoding: "utf8" })
          .split("\n")
          .filter(Boolean)
    : (q) => bm25(docs, q);
  console.log(JSON.stringify(evaluate(questions, search, k), null, 2));
}
