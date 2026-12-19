import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bm25, evaluate } from "../../scripts/retrieval-eval.mjs";
import { tempDir } from "../helpers.js";

const docs = [
  { path: "wiki/learnings/reset.md", text: "Password reset links expire after thirty minutes. The reset email is sent by the mailer." },
  { path: "wiki/decisions/db.md", text: "We chose Postgres for orders because of transactions." },
  { path: "wiki/topics/ci.md", text: "The pipeline runs lint, tests and a build on every merge request." },
];

describe("scripts/retrieval-eval.mjs", () => {
  it("bm25 ranks the page that holds the words first and drops pages with none", () => {
    expect(bm25(docs, "when do reset links expire")[0]).toBe("wiki/learnings/reset.md");
    expect(bm25(docs, "zebra")).toEqual([]);
  });

  it("hit@k, split into plain and paraphrased questions", () => {
    const qs = [
      { q: "reset links expire", pages: ["wiki/learnings/reset.md"] },
      { q: "which database holds orders", pages: ["wiki/decisions/db.md"], paraphrase: true },
      { q: "why do sessions end early", pages: ["wiki/topics/ci.md"], paraphrase: true },
    ];
    const r = evaluate(qs, (q) => bm25(docs, q), 3);
    expect([r.total, r.plain, r.paraphrased]).toEqual([3, 1, 0.5]);
    expect(r.rows.map((x) => x.hit)).toEqual([true, true, false]);
  });

  it("the command runs on a brain folder and prints JSON", () => {
    const dir = tempDir();
    for (const d of docs) {
      mkdirSync(join(dir, d.path, ".."), { recursive: true });
      writeFileSync(join(dir, d.path), d.text);
    }
    const file = join(tempDir(), "q.json");
    writeFileSync(file, JSON.stringify([{ q: "where is Postgres chosen", pages: ["wiki/decisions/db.md"] }]));
    const out = JSON.parse(execFileSync(process.execPath, ["scripts/retrieval-eval.mjs", file, dir, "--k", "1"], { encoding: "utf8" }));
    expect(out).toMatchObject({ k: 1, total: 1, hit: 1 });
  });
});
