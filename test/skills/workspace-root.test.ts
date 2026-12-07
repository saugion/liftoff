import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = (name: string) => join(__dirname, "..", "..", "plugin", "skills", `liftoff-${name}`);
// Every skill keeps the steps for a repository of a workspace in a reference, read only then (the gate itself stays in SKILL.md).
const onDemand: Record<string, string[]> = {
  build: ["inside-repository.md"],
  plan: ["inside-repository.md", "workspace.md"],
  ticket: ["inside-repository.md"],
};
const skill = (name: string) =>
  [readFileSync(join(dir(name), "SKILL.md"), "utf8"), ...(onDemand[name] ?? []).map((f) => readFileSync(join(dir(name), "references", f), "utf8"))]
    .join("\n")
    .replace(/\s+/g, " ");
const has = (name: string, ...phrases: string[]) => {
  for (const p of phrases) expect(skill(name), `${name}: ${p}`).toContain(p);
};

describe.each(["plan", "build", "ticket"])("liftoff-%s started inside a repository of a workspace", (name) => {
  it("adopts the setup one level up, with git in the repository and paths on the config root", () => {
    has(name, "hint.workspaceRoot", '--root "<config root>"', 'git -C "<repo>"', "to the config root, never to the current directory");
  });
  it("stops outside Claude Code and names the folder to start from", () => {
    has(
      name,
      "**First: only Claude Code goes on from here.**",
      "GitHub Copilot or any other agent stops now",
      "no further command",
      "start the agent in `<config root>`",
    );
    const text = skill(name);
    expect(text.indexOf("only Claude Code goes on"), "before any further step").toBeLessThan(text.indexOf('--root "<config root>"'));
  });
  it("says how to approve a Jira server waiting in this folder", () => {
    has(name, "approved folder by folder", "claude mcp reset-project-choices");
  });
});

describe.each(["connect", "brain"])("liftoff-%s started inside a repository of a workspace", (name) => {
  it("says to start from the root, and changes nothing", () => {
    has(name, "hint.workspaceRoot", "start the agent in that folder");
  });
});

describe("liftoff-ticket checks the folder before it asks anything", () => {
  it("says so at the top of step 1", () => {
    has("ticket", "Do this whole step first, before you ask the person anything");
  });
});

describe("liftoff-plan sends a repository to the agent check from the table itself", () => {
  it("says there that only Claude Code goes on", () => {
    has("plan", "| Claude Code only: any other agent stops here.");
  });
});

describe.each(["plan", "build"])("liftoff-%s and the shared rules", (name) => {
  it("checks the loaded instructions only from a repository, before opening any file, and stops with the way back", () => {
    has(
      name,
      "only when the config root is not the folder you started in",
      "Open no file first",
      "does not count as loaded",
      "External CLAUDE.md includes",
      "`/exit`",
    );
    const text = skill(name);
    expect(text.indexOf("Shared rules"), "in step 1").toBeLessThan(text.indexOf("## 2."));
  });
});

describe("liftoff-plan in a workspace", () => {
  it("names one repository per section and corrects a refusal only after a yes", () => {
    has(
      "plan",
      "`Repository: <name>`",
      "workspace.rootRepository",
      "two sections",
      "`candidates`",
      "write the line only after their yes",
      "never guess",
      "open LiftOff",
      "repository-left-out",
      "repository-mismatch",
    );
  });
});

describe("sections that change nothing", () => {
  it("are 'none' for Plan, and Build says so when no repository changes", () => {
    has("plan", "`Repository: none`", "changes nothing", "never for a section that edits a file of a repository");
    has("build", "`workspace.changed` is empty");
  });
});

describe("liftoff-build in a workspace", () => {
  it("goes to its workspace steps before any clean-tree check", () => {
    has("build", "references/workspace.md", "workspace.changed");
    const text = skill("build");
    expect(text.indexOf("Several repositories")).toBeLessThan(text.indexOf("`git status` must show a clean tree"));
  });
});
