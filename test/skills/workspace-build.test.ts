// The words Build follows in a workspace of several repositories (references/workspace.md), and the way the skill leads
// there. What the words make an agent do is checked by real runs.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const PLUGIN = join(__dirname, "..", "..", "plugin");
const read = (...rel: string[]) => readFileSync(join(PLUGIN, ...rel), "utf8").replace(/\s+/g, " ");
const skill = read("skills", "liftoff-build", "SKILL.md");
const guide = read("skills", "liftoff-build", "references", "workspace.md");
const plan = ["SKILL.md", "workspace.md"].map((f) => read("skills", "liftoff-plan", f === "SKILL.md" ? f : `references/${f}`)).join(" "); // Plan reads its workspace steps from a reference
const reviewer = read("agents", "liftoff-reviewer.md");
const has = (text: string, ...phrases: string[]) => {
  for (const p of phrases) expect(text, p).toContain(p);
};
const before = (text: string, a: string, b: string) => {
  expect(text.indexOf(a), a).toBeGreaterThan(-1);
  expect(text.indexOf(a), `${a} comes before ${b}`).toBeLessThan(text.indexOf(b));
};

describe("Build leads a workspace to its own steps", () => {
  it("reads them in step 1, before any git command, and again where the branches start", () => {
    expect(skill).not.toContain("building across repositories is not supported yet");
    has(skill, "If its answer has `workspace`, read `references/workspace.md`", "**In a workspace** follow `references/workspace.md` from here on");
    before(skill, "read `references/workspace.md`", "`git status` must show a clean tree");
    before(skill, "**In a workspace** follow `references/workspace.md`", "Show what will happen: the branch `build.branch`");
  });
  it("stops when its own steps cannot be read, and gets them no other way", () => {
    has(skill, "If that file cannot be read, stop, name it", "never read it through a shell command");
  });
  it("still stops over a nested repository that is not one of the workspace", () => {
    has(skill, "neither listed in the root's `.gitmodules` nor one of `workspace.repositories`");
  });
});

describe("the contract the workspace steps rely on", () => {
  const all = `${skill} ${guide}`;
  it.each([
    "build.repositories",
    "`name`",
    "`path`",
    "`mrTemplate`",
    "`mrDescriptionFile`",
    "`mrCreate`",
    "workspace.changed",
    "workspace.repositories",
    "sections[].repository",
    "`repositories`",
    "`unmet`",
    "`errors`",
    "clean-review --key <KEY>",
    "mr-template-missing",
  ])("%s is named", (key) => has(all, key));
  it("takes every folder from the CLI", () => {
    has(guide, 'git -C "<path>"', "Never join a folder name to the root yourself", "ignore the top-level `build.mrCreate`");
  });
  it("no destructive command inside a code span", () => {
    const raw = readFileSync(join(PLUGIN, "skills", "liftoff-build", "references", "workspace.md"), "utf8");
    const spans = [...raw.matchAll(/```[\s\S]*?```/g), ...raw.matchAll(/`[^`\n]+`/g)].map((m) => m[0]);
    for (const s of spans)
      expect(s).not.toMatch(/--force|-f\b.*push|add -f|--no-verify|mr merge|reset --hard|git stash|branch -D|--token|printenv|add-generic-password/);
  });
});

describe("where Build starts, what it checks, the branches", () => {
  it("from a repository goes on only when the plan changes that one alone", () => {
    has(
      guide,
      "pwd -P",
      "exactly one name and its entry's `path` is that folder",
      "create no branch and change no project file",
      "saved ticket",
      "start the agent in `<config root>`",
    );
  });
  it("checks every changed repository before creating anything, and reports all problems at once", () => {
    has(
      guide,
      "rev-parse --verify -q HEAD",
      "status --porcelain",
      "are not counted",
      "refs/remotes/origin/<target>",
      "no `origin`",
      "does not stop",
      "all at once",
      "create nothing",
    );
    before(guide, "## W1. Check every repository", "## W2. Branches");
  });
  it("one preview and one yes for the branches; manual hands them over", () => {
    has(guide, "One preview", "one yes", "may leave one out", "switch -c", "`manual`");
  });
});

describe("sections", () => {
  it("reads the repository's rules, runs its checks there, numbers the commit", () => {
    has(guide, "AGENTS.md", "in that folder", "`<KEY>: section <n>, <title>`", "`Repository: none`");
  });
  it("compares every repository after each section and stops on a change elsewhere", () => {
    has(guide, "Before the first section", "after each section", "any other repository", "go back to the Plan skill", "never delete it");
  });
  it("checks ignored files with -q and lets them in only after a yes", () => {
    has(guide, 'check-ignore -q -- "<file>"', "exit 0 means ignored", "`!/<folder>/`", "only after a yes", "Never force a file in");
  });
});

describe("review, descriptions, push, hand-over", () => {
  it("one reviewer and one result for each repository, with the file names the CLI reads", () => {
    has(guide, "`clean-review-<KEY>.<name>`", "`clean-review-<KEY>`", "answer `unclear`, not `no`", "every criterion as unsettled", "`<KEY>: review fixes`");
    has(reviewer, "clean-review-<KEY>.<repository>.md", "`unread`");
  });
  it("names a root file that was refused and never gets it another way", () => {
    has(guide, "never get it another way", "run without", "Never read `<config root>/AGENTS.md` yourself");
  });
  it("one description for each repository naming the others and the merge order", () => {
    has(guide, "the other repositories", "same branch", "`Merge order:`");
  });
  it("offers the brain ingest in the configuration repository, never on another repository's branch", () => {
    has(guide, "## W6b", "`brain.afterBuild` is `propose`", "`<KEY>: brain ingest`", "brain/<the ticket key", "Never push from here", "Skip the handbook");
  });
  it("one yes for the pushes, stops at the first failure, never pushes twice", () => {
    has(guide, "Read the ticket again", "push -u origin", "stop at the first failure", "needs a new yes", "already on the remote");
  });
  it("hands over a block for each repository", () => {
    has(guide, "one block for each repository", "after the push", "no git step");
  });
});

describe("resume", () => {
  it("reads git and asks about every mismatch, recreating nothing", () => {
    has(
      guide,
      "## Resuming",
      "ls-remote --heads origin",
      "ticked section with no commit",
      "commit with no tick",
      "no current section",
      "branch that is gone",
      "Never recreate, reset or redo",
    );
  });
});

describe("what the real runs found unclear", () => {
  it("manual mode changes nothing before the branches, and reviews only commits", () => {
    has(guide, "change no project file until then, even if asked to go on", "the review runs after the engineer committed", "clean review not run");
  });
  it("opens only the folders that are ignored, and stops there until answered", () => {
    has(guide, "without a trailing slash", "only for the folders that this answers ignored", "do not tick the section or go on");
  });
  it("a repository that cannot be pushed gets no push command, and its descriptions do not say so", () => {
    has(guide, "no push command", "must be added first", "Say nothing in a description about a repository that cannot be pushed");
  });
  it("after a failed push asks once, then hands over", () => {
    has(guide, "ask once; on a no, go to W8");
  });
  it("on a resume: changes are not a failure, the baseline is taken now, one repository per message, a review still stands", () => {
    has(
      guide,
      "uncommitted changes are not a failure",
      "the first section you do in this session",
      "one repository per message",
      "still stands when that repository's diff has not changed",
    );
  });
  it("manual mode: branches just made are no resume, the self-check reads the working tree, the ticket is read again", () => {
    has(guide, "is not a resume", "read the working tree", "before the hand-over");
  });
  it("gives the reviewer the repository's path, and reads the template where the CLI says", () => {
    has(guide, "the repository's `path`", "it may be the root's");
  });
  it("says what the first check comes before, and where to look for a nested repository from inside one", () => {
    has(skill, "comes before any git command that writes", "from inside a repository, look in that folder only");
  });
});

describe("Plan and the merge order", () => {
  it("asks only when more than one repository changes, and writes one sentence above the sections", () => {
    has(plan, "changes more than one repository", "`Merge order:`", "above the first section");
  });
});
