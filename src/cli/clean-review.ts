import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { practiceMode, projectsOf, typeOfTicket, type Config } from "../config/index.js";
import { KEY_RE, planFile } from "../plan/build.js";
import { checkCleanReview, unmetAcross } from "../plan/cleanreview.js";
import { splitCriteria } from "../plan/criteria.js";
import { readPlan } from "../plan/file.js";
import { readTicket, readWithMap } from "../plan/ticket.js";
import { isInside, resolveReal } from "./fsutil.js";
import { readConfigWithPin, readFailure } from "./read-config.js";
import { checkRepositories } from "./repository-check.js";
import type { Handler, Outcome } from "./types.js";
import { ROOT_REPOSITORY, workspaceInfo } from "./workspace.js";

const fail = (
  code: "usage" | "clean-review-missing" | "clean-review-invalid" | "plan-missing" | "plan-invalid",
  message: string,
  exitCode: 1 | 2 = 1,
): Outcome => ({ exitCode, body: { ok: false, errors: [{ code, message }] } });

type Loaded = { raw: unknown } | { code: "clean-review-missing" | "clean-review-invalid"; message: string };

function load(realRoot: string, rel: string): Loaded {
  const file = join(realRoot, rel);
  if (!existsSync(file)) return { code: "clean-review-missing", message: `${rel} not found: the review was not run, or its result was not saved` };
  try {
    if (statSync(file).size > 1_000_000) return { code: "clean-review-invalid", message: "the review file is larger than 1,000,000 bytes" };
    return { raw: JSON.parse(readFileSync(file, "utf8")) };
  } catch (e) {
    return { code: "clean-review-invalid", message: `cannot read the review as JSON: ${e instanceof Error ? e.message : String(e)}` };
  }
}

// In a workspace the configuration repository ('.') keeps the plain name; every other one adds its folder.
const resultFile = (key: string, repository?: string) =>
  `.liftoff/tmp/clean-review-${key}${repository === undefined || repository === ROOT_REPOSITORY ? "" : `.${repository}`}.json`;

// The ticket's criteria, when its saved JSON is there: every one needs a verdict.
function ticketCriteria(realRoot: string, key: string, config: Config): string[] | undefined {
  const ticketFile = join(realRoot, ".liftoff", "tmp", `${key}.json`);
  if (!existsSync(ticketFile)) return undefined;
  const t = readTicket(readFileSync(ticketFile, "utf8"));
  if ("error" in t) return undefined;
  const km = KEY_RE.exec(t.key);
  const info = km ? projectsOf(config).find((p) => p.project === km[1]) : undefined;
  const type = info ? typeOfTicket(info.issueTypes, t) : undefined;
  return splitCriteria(readWithMap(t, type).acceptanceCriteria.text).map((c) => c.id);
}

// Read-only. Checks `.liftoff/tmp/clean-review-<KEY>.json`, the result of the clean-context review the Build skill asked for, against
// the criteria of the ticket (`.liftoff/tmp/<KEY>.json`). It judges no finding: it says what is unmet and what must be decided.
// In a workspace there is one result for each repository the plan changes.
export const cleanReviewCommand: Handler = ({ root, key }) => {
  if (!key || !KEY_RE.test(key)) return fail("usage", "clean-review needs --key <ISSUE-KEY> (like PROJ-123)", 2);
  const read = readConfigWithPin(root);
  if (read.kind !== "ok") return { exitCode: 1, body: { ok: false, errors: readFailure(root, read) } };
  const mode = practiceMode(read.config, "clean-review");
  const realRoot = resolveReal(root);
  const ids = ticketCriteria(realRoot, key, read.config);
  const workspace = workspaceInfo(root, read.config);

  if (!workspace) {
    const rel = resultFile(key);
    const loaded = load(realRoot, rel);
    if ("code" in loaded) return fail(loaded.code, loaded.message);
    const report = checkCleanReview(loaded.raw, ids);
    return { exitCode: report.ok ? 0 : 1, body: { ...report, mode, criteriaKnown: ids !== undefined, path: rel } };
  }

  const planPath = join(realRoot, planFile(key));
  if (!existsSync(planPath)) return fail("plan-missing", `${planFile(key)} not found: run the Plan skill first`);
  if (!isInside(realRoot, resolveReal(planPath))) return fail("plan-invalid", `${planFile(key)} resolves outside the repository`);
  const plan = readPlan(readFileSync(planPath, "utf8"), key);
  if (!plan.ok) return fail("plan-invalid", plan.errors.join("; "));
  const { problems, changed } = checkRepositories(plan.body, workspace);
  if (problems.length > 0) return fail("plan-invalid", problems.map((p) => p.message).join(" "));

  const raws: unknown[] = [];
  const repositories = changed.map((name) => {
    const path = resultFile(key, name);
    const loaded = load(realRoot, path);
    if ("code" in loaded) return { name, path, ok: false, errors: [{ code: loaded.code as string, message: loaded.message }] };
    raws.push(loaded.raw);
    return { name, path, ...checkCleanReview(loaded.raw, ids) };
  });
  const errors = repositories.flatMap((r) => r.errors.map((e) => ({ code: e.code, repository: r.name, message: e.message })));
  const ok = errors.length === 0;
  // Nothing is called met while a review is missing or wrong.
  const unmet = changed.length === 0 ? [] : ok ? unmetAcross(raws, ids) : (ids ?? []);
  return { exitCode: ok ? 0 : 1, body: { ok, mode, criteriaKnown: ids !== undefined, repositories, errors, unmet } };
};
