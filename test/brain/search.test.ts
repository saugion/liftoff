import { describe, expect, it } from "vitest";
import { ftsQuery, readFront } from "../../src/brain/search.js";
import { repo } from "../plan/helpers.js";
import { CFG, call, healthy, page, put, quote } from "./helpers.js";

const hits = (dir: string, ...args: string[]) =>
  call(dir, "brain-search", ...args).body.hits as { path: string; scope: string; title: string; snippet: string; score: number }[];

describe("ftsQuery", () => {
  it("keeps letters and digits only, so no query is FTS syntax", () => {
    expect(ftsQuery('reset* OR "links" NEAR(a b) -x')).toBe('"reset"* OR "or" OR "links"* OR "near"*');
    expect(ftsQuery("   ?! ")).toBeUndefined();
    expect(ftsQuery("a b")).toBeUndefined(); // one-letter words are noise
  });
});

describe("readFront", () => {
  it("reads title, type, summary and tags, and falls back to the heading or the file name", () => {
    expect(readFront("w/a.md", "---\ntitle: T\ntype: topic\nsummary: S\ntags: [x, y]\n---\nbody").tags).toEqual(["x", "y"]);
    expect(readFront("w/a.md", "# Heading\ntext").title).toBe("Heading");
    expect(readFront("w/some-page.md", "text only").title).toBe("some-page");
    expect(readFront("w/a.md", "---\n: : :\n---\n# H\n").title).toBe("H");
  });
});

describe("brain-search", () => {
  it("finds the page that holds the words, with a snippet and a score, and nothing for unrelated words", () => {
    const { dir, raw } = healthy();
    put(
      dir,
      "brain/wiki/decisions/db.md",
      page("Orders database", [raw], "We chose Postgres because of transactions.\n").replace("type: learning", "type: decision"),
    );
    const h = hits(dir, "--q", "which database, Postgres?");
    expect(h[0]).toMatchObject({ path: "brain/wiki/decisions/db.md", scope: "wiki", title: "Orders database" });
    expect(h[0]!.snippet).toContain("[Postgres]");
    expect(h[0]!.score).toBeGreaterThan(0);
    expect(hits(dir, "--q", "zebra giraffe")).toEqual([]);
  });

  it("matches the start of a longer word and ranks the title above the body", () => {
    const { dir } = healthy();
    expect(hits(dir, "--q", "expire")[0]!.path).toMatch(/learnings\/(reset|other)\.md$/); // "expires" in the quote
    expect(call(dir, "brain-search", "--q", "expire").body).toMatchObject({ ok: true, scope: "shared", searched: 2 });
    expect(hits(dir, "--q", "Reset")[0]!.path).toBe("brain/wiki/learnings/reset.md");
  });

  it("--limit, --type and --tag narrow the answer", () => {
    const { dir, raw } = healthy();
    put(dir, "brain/wiki/topics/t.md", page("Tagged", [raw], "The reset link.\n", "tags: [auth]\n").replace("type: learning", "type: topic"));
    expect(hits(dir, "--q", "reset link", "--limit", "1")).toHaveLength(1);
    expect(hits(dir, "--q", "reset link", "--type", "topic").map((h) => h.path)).toEqual(["brain/wiki/topics/t.md"]);
    expect(hits(dir, "--q", "reset link", "--tag", "auth").map((h) => h.path)).toEqual(["brain/wiki/topics/t.md"]);
    expect(hits(dir, "--q", "reset link", "--tag", "nope")).toEqual([]);
  });

  it("the personal layer is searched only with --scope personal, and never mixed into shared results", () => {
    const { dir } = healthy();
    put(dir, ".liftoff/brain/notes/me.md", "I always forget the zebrafish rule.\n");
    put(dir, ".liftoff/brain/hot.md", "- remember the zebrafish\n");
    expect(hits(dir, "--q", "zebrafish")).toEqual([]);
    expect(
      hits(dir, "--q", "zebrafish", "--scope", "personal")
        .map((h) => [h.path, h.scope])
        .sort(),
    ).toEqual([
      [".liftoff/brain/hot.md", "personal"],
      [".liftoff/brain/notes/me.md", "personal"],
    ]);
  });

  it("--scope handbook searches the handbook pages, not their index", () => {
    const { dir } = healthy();
    put(
      dir,
      "brain/handbook/small-slices.md",
      "---\ntitle: Small slices\ntype: practice\nupdated: 2026-11-20\nsummary: One section, one change.\n---\n\n## Why\nBig diffs hide mistakes.\n",
    );
    put(dir, "brain/handbook/index.md", "- [Small slices](small-slices.md) mistakes\n");
    expect(hits(dir, "--q", "mistakes", "--scope", "handbook").map((h) => h.path)).toEqual(["brain/handbook/small-slices.md"]);
    expect(hits(dir, "--q", "mistakes", "--scope", "wiki")).toEqual([]);
    expect(hits(dir, "--q", "mistakes").map((h) => h.scope)).toEqual(["handbook"]);
  });

  it("a page whose front matter the checker rejects is still found", () => {
    const { dir } = healthy();
    put(dir, "brain/wiki/topics/odd.md", "---\ntitle: Odd\nextra: 1\n---\nThe quokka page.\n");
    expect(hits(dir, "--q", "quokka").map((h) => h.path)).toEqual(["brain/wiki/topics/odd.md"]);
  });

  it("refuses a missing or long query, a bad scope and a bad limit, and writes nothing", () => {
    const { dir } = healthy();
    const codes = (...a: string[]) => call(dir, "brain-search", ...a).body.errors?.[0]?.code;
    expect(codes()).toBe("search-invalid");
    expect(codes("--q", " ")).toBe("search-invalid");
    expect(codes("--q", "x".repeat(301))).toBe("search-invalid");
    expect(codes("--q", "reset", "--scope", "raw")).toBe("search-invalid");
    for (const l of ["0", "21", "two", "1.5"]) expect(codes("--q", "reset", "--limit", l), l).toBe("search-invalid");
  });

  it("no brain section -> no-brain; the options are refused on other commands", () => {
    const dir = repo(CFG.replace(/brain:.*\n/, ""));
    expect(call(dir, "brain-search", "--q", "x").body.errors[0].code).toBe("no-brain");
    expect(call(dir, "brain-get", "--path", "x.md").body.errors[0].code).toBe("no-brain");
    const r = call(dir, "brain-check", "--q", "x");
    expect([r.exitCode, r.body.errors[0].code]).toEqual([2, "usage"]);
  });
});

describe("brain-get", () => {
  it("returns a page by the path brain-search gave, with its text", () => {
    const { dir, raw } = healthy();
    const r = call(dir, "brain-get", "--path", "brain/wiki/learnings/reset.md");
    expect(r.exitCode).toBe(0);
    expect(r.body).toMatchObject({ ok: true, scope: "wiki", title: "Reset", type: "learning", path: "brain/wiki/learnings/reset.md" });
    expect(r.body.text).toContain(quote(raw).split("\n")[0]);
  });

  it("refuses anything that is not a page of the three scopes: raw sources, config, other files, outside paths", () => {
    const { dir, raw } = healthy();
    put(dir, "secret.md", "x\n");
    for (const p of [
      `brain/${raw}`,
      "liftoff.yaml",
      "secret.md",
      "../x.md",
      "brain/wiki/../raw/x.md",
      "brain/index.md",
      "/etc/passwd",
      "brain/wiki/learnings/missing.md",
    ]) {
      const r = call(dir, "brain-get", "--path", p);
      expect([r.exitCode, r.body.errors[0].code], p).toEqual([1, "page-not-found"]);
    }
    expect(call(dir, "brain-get").body.errors[0].code).toBe("search-invalid");
  });
});
