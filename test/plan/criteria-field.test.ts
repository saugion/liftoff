import { describe, expect, it } from "vitest";
import { CONFIG, cli, repo } from "./helpers.js";

// A type whose reading map takes the acceptance criteria from a field (the fixture's Bug: customfield_10201). Plan reads only that field,
// so a ticket created with the criteria in the description alone would be read back with none.
const FIELD = "customfield_10201";
const draft = (tickets: object[]) => cli(["draft-tickets", "--root", repo(CONFIG, { "d.json": JSON.stringify({ tickets }) }), "--file", "d.json"]).body.tickets;
const bug = (description: string, extra: object = {}) => ({ type: "Bug", summary: "Reset link opens a blank page", description, ...extra });

describe("a type whose acceptance criteria live in a field", () => {
  it("is created with the criteria in that field, and the description keeps them", () => {
    const t = draft([bug("h2. Context\n\nthe steps\n\nh2. Acceptance criteria\n\n* The form opens.\n* No console error.")])[0];
    expect(t.errors).toEqual([]);
    expect(t.call.args.additional_fields[FIELD]).toBe("* The form opens.\n* No console error.");
    expect(t.call.args.description).toContain("h2. Acceptance criteria");
  });
  it("reads the heading of every format the Ticket skill writes", () => {
    for (const d of ["## Acceptance criteria\n- a\n- b", "h2. Acceptance criteria\n* a\n* b", "**Acceptance criteria**\n- a\n- b"]) {
      const t = draft([bug(`${d.startsWith("**") ? "Context\n\n" : ""}${d}`)])[0];
      expect(t.call.args.additional_fields?.[FIELD], d).toMatch(/a[\s\S]*b/);
    }
  });
  it("leaves the field alone when the draft sets it itself", () => {
    const t = draft([bug("h2. Acceptance criteria\n* from the description", { fields: { [FIELD]: "set by the person" } })])[0];
    expect(t.call.args.additional_fields[FIELD]).toBe("set by the person");
  });
  it("sets nothing when the description has no criteria section", () => {
    const t = draft([bug("h2. Context\n\nonly the steps", { priority: "Medium" })])[0];
    expect(t.call.args.additional_fields[FIELD]).toBeUndefined();
    expect(t.call.args.additional_fields.priority).toEqual({ name: "Medium" });
  });
  it("does not touch a type whose criteria are under a heading", () => {
    const t = draft([{ type: "Story", summary: "Reset", description: "h2. Acceptance criteria\n* a" }])[0];
    expect(t.call.args.additional_fields?.[FIELD]).toBeUndefined();
  });
});
