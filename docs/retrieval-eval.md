# Measuring retrieval on real questions

Before adding embeddings, reranking or a heavier search tool, measure whether plain search finds the right page on this
team's own wiki. This is a manual procedure with a small script. Decision context: `docs/decisions/DECISIONS.md`,
"Memory and search" (117, 118).

## 1. Write the questions

Collect **about 20 real questions** people on the team asked, or would ask an agent: from tickets, merge request threads, chat,
onboarding. For each one, name the page(s) under `wiki/` that answer it. Make **at least a third paraphrased**: they use other
words than the page does ("how long is the link valid?" for a page that says "reset links expire after 30 minutes"). Those are
the ones that decide whether embeddings are ever needed.

Keep the file with the team's wiki, or anywhere outside this repository (the questions are the team's, not LiftOff's):

```json
[
  { "q": "How long does a password reset link last?", "pages": ["wiki/learnings/password-reset.md"] },
  { "q": "Which database do we use for orders, and why?", "pages": ["wiki/decisions/orders-database.md"], "paraphrase": true }
]
```

Paths are relative to the brain folder and use `/`.

## 2. Run each way of finding a page

```bash
node scripts/retrieval-eval.mjs questions.json <brain dir> --k 3
```

The script prints JSON with `hit` (the share of questions where a right page is in the top 3), the same split into `plain` and
`paraphrased`, and per question the `top` pages it found. Without `--cmd` it uses a small built-in BM25 over the page text.

Compare it with the other ways an agent can find a page:

| Way | How to measure |
|---|---|
| Reading `index.md` | For each question, read the index rows (title, summary, tags) yourself and note whether the right page is the one you would open. Score by hand: this is what an agent does today. |
| `rg` | `--cmd "rg -il -e {q} wiki \| head -20"` is too literal for a whole sentence. Try keywords: put 2-3 words per question in a `"q"` copy of the file. |
| `brain-search` | When it exists (#57): `--cmd "node plugin/bin/liftoff.mjs brain-search --q {q} --root . \| jq -r '.hits[].path'"`, adjusted to its real output. |

`--cmd` runs in the brain folder and must print one path per line, best first.

## 3. Decide, and write it down

- If `paraphrased` is about as good as `plain`, and `hit` is high (say 0.8 or more), plain search is enough. Say so.
- If paraphrased questions fail where plain ones pass, a small embedding model fused with the BM25 ranking is worth a try. Even
  then, start with the smallest one, not a reranker.
- Record the result, the date, the number of pages and the number of questions as one entry in `docs/decisions/DECISIONS.md`.
  The grep-over-vectors claim came from a second-hand summary, so this local number is the evidence that counts.

Re-run it when the wiki grows by half, or when people say an agent missed a page that exists.
