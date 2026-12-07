// The clean review in a workspace: one reviewer for each repository the plan changes, one result file each, one answer.
import { describe, expect, it, vi } from "vitest";
import { cliFrom, planText, put, workspace } from "./workspace-fixture.js";

vi.mock("../../src/cli/version.js", async (actual) => ({ ...(await actual<typeof import("../../src/cli/version.js")>()), INSTALLED_VERSION: "0.8.0" }));

const TICKET = JSON.stringify({ key: "PROJ-1", summary: "S", issue_type: { name: "Story" }, description: "## Acceptance criteria\n- one\n- two" });
const verdict = (met: Record<string, "yes" | "no" | "unclear">, findings: object[] = []) =>
  JSON.stringify({ criteria: Object.entries(met).map(([id, m]) => ({ id, met: m, ...(m === "yes" && { evidence: `a.ts:1 ${id}` }) })), findings });

function setup(sections: string[], files: Record<string, string> = {}) {
  const root = workspace({ rootRepo: true });
  put(root, ".liftoff/tmp/PROJ-1.json", TICKET);
  put(root, ".liftoff/plans/PROJ-1.md", planText(sections));
  for (const [name, text] of Object.entries(files)) put(root, `.liftoff/tmp/${name}`, text);
  return cliFrom(root, ["clean-review", "--key", "PROJ-1"]);
}
const BOTH = ["Repository: api", "Repository: web", "Repository: none"];

describe("clean-review in a workspace", () => {
  it("reads one result for each repository the plan changes; met by one yes and no no", () => {
    const { exitCode, body } = setup(BOTH, {
      "clean-review-PROJ-1.api.json": verdict({ AC1: "yes", AC2: "unclear" }, [
        { id: "F1", kind: "untested", severity: "should", file: "a.ts", line: 1, text: "no test" },
      ]),
      "clean-review-PROJ-1.web.json": verdict({ AC1: "unclear", AC2: "yes" }),
    });
    expect(exitCode).toBe(0);
    expect(body).toMatchObject({ ok: true, criteriaKnown: true, errors: [], unmet: [] });
    expect(body.repositories.map((r: any) => [r.name, r.path, r.unmet])).toEqual([
      ["api", ".liftoff/tmp/clean-review-PROJ-1.api.json", ["AC2"]],
      ["web", ".liftoff/tmp/clean-review-PROJ-1.web.json", ["AC1"]],
    ]);
    expect(body.repositories[0].findings).toMatchObject({ total: 1, should: 1 });
    expect(body.repositories[1].findings.total).toBe(0);
  });

  it("a 'no' anywhere leaves the criterion unmet, and so does 'unclear' everywhere", () => {
    const { body } = setup(BOTH, {
      "clean-review-PROJ-1.api.json": verdict({ AC1: "yes", AC2: "unclear" }),
      "clean-review-PROJ-1.web.json": verdict({ AC1: "no", AC2: "unclear" }),
    });
    expect(body.unmet).toEqual(["AC1", "AC2"]);
  });

  it("the configuration repository keeps the plain file name", () => {
    const { body } = setup(["Repository: ."], { "clean-review-PROJ-1.json": verdict({ AC1: "yes", AC2: "yes" }) });
    expect(body.ok).toBe(true);
    expect(body.repositories.map((r: any) => [r.name, r.path])).toEqual([[".", ".liftoff/tmp/clean-review-PROJ-1.json"]]);
  });

  it("a missing result is named; the others are still read", () => {
    const { exitCode, body } = setup(BOTH, { "clean-review-PROJ-1.api.json": verdict({ AC1: "yes", AC2: "yes" }) });
    expect(exitCode).toBe(1);
    expect(body.ok).toBe(false);
    expect(body.errors).toEqual([{ code: "clean-review-missing", repository: "web", message: expect.stringContaining("clean-review-PROJ-1.web.json") }]);
    expect(body.repositories.map((r: any) => r.ok)).toEqual([true, false]);
    // nothing is called met while a review is missing
    expect(body.unmet).toEqual(["AC1", "AC2"]);
  });

  it("every review must answer every criterion, and its errors say which repository", () => {
    const { body } = setup(BOTH, {
      "clean-review-PROJ-1.api.json": verdict({ AC1: "yes", AC2: "yes" }),
      "clean-review-PROJ-1.web.json": verdict({ AC1: "yes" }),
    });
    expect(body.errors).toEqual([{ code: "clean-review-incomplete", repository: "web", message: expect.stringContaining("AC2") }]);
    expect(body.unmet).toEqual(["AC1", "AC2"]);
  });

  it("a result that is not JSON is invalid, for that repository", () => {
    const { body } = setup(["Repository: api"], { "clean-review-PROJ-1.api.json": "{nope" });
    expect(body.errors).toEqual([{ code: "clean-review-invalid", repository: "api", message: expect.any(String) }]);
  });

  it("a plan that changes nothing has nothing to review", () => {
    expect(setup(["Repository: none"]).body).toMatchObject({ ok: true, repositories: [], errors: [], unmet: [] });
  });

  it("needs the plan, and a plan whose sections name their repository", () => {
    const root = workspace();
    expect(cliFrom(root, ["clean-review", "--key", "PROJ-1"]).body.errors[0].code).toBe("plan-missing");
    expect(setup(["no line"]).body.errors[0].code).toBe("plan-invalid");
  });
});
