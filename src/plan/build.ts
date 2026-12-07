import { join } from "node:path";
import { commitTypeOf, type CodeHostConfig, type IssueType, type TrackerConfig } from "../config/index.js";
import { shQuote } from "../connect/shell.js";
import type { Ticket } from "./ticket.js";

export const KEY_RE = /^([A-Z][A-Z0-9_]+)-[0-9]+$/;
export const planFile = (key: string) => `.liftoff/plans/${key}.md`;
// In a workspace each repository has its own; the configuration repository ('.') keeps the plain name.
export const mrDescriptionFile = (key: string, folder?: string) => `.liftoff/plans/${key}${folder === undefined || folder === "." ? "" : `.${folder}`}.mr.md`;

// Lowercase ASCII words joined by '-', at most 40 chars, no leading or trailing '-'.
export function slugify(s: string, max = 40): string {
  const slug = s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return slug || "work";
}

export const fill = (pattern: string, values: Record<string, string>) =>
  pattern.replace(/\{(key|slug|type|summary|commitType)\}/g, (_m, k: string) => values[k] ?? "");

// A git ref the shell and git both accept, whatever literal text the pattern had.
export function safeBranch(name: string): string {
  const b = name
    .replace(/[^A-Za-z0-9._/-]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/\/{2,}/g, "/")
    .replace(/^[-/.]+|[/.-]+$/g, "")
    .replace(/\.lock$/, "");
  return b || "work";
}

export interface BuildInfo {
  branch: string;
  title: string;
  targetBranch: string | null;
  labels: string[];
  reviewers: string[];
  mrTemplate: string | null;
  transitions: { start: { name: string; fields?: Record<string, unknown> } | null; review: { name: string; fields?: Record<string, unknown> } | null };
  readOnly: boolean;
  planFile: string;
  mrDescriptionFile: string;
  mrCreate: string | null;
}

// What differs from one repository of a workspace to the next. The branch, the title and the rest are the same for all.
export interface RepositoryBuild {
  name: string; // the folder, or '.' for the configuration repository
  path: string;
  mrTemplate: string | null;
  mrDescriptionFile: string; // relative to the config root, like the top-level one
  mrCreate: string | null;
}

// The exact merge request command, for the engineer to run.
function glabCreate(b: Pick<BuildInfo, "branch" | "title" | "targetBranch" | "labels" | "reviewers">, descriptionFile: string): string {
  return [
    "glab mr create",
    `--source-branch ${shQuote(b.branch)}`,
    ...(b.targetBranch ? [`--target-branch ${shQuote(b.targetBranch)}`] : []),
    `--title ${shQuote(b.title)}`,
    `--description-file ${shQuote(descriptionFile)}`,
    ...b.labels.map((l) => `--label ${shQuote(l)}`),
    ...b.reviewers.map((r) => `--reviewer ${shQuote(r)}`),
    "--yes",
  ].join(" ");
}

// `cd` first: glab takes the project from the remote of the folder it runs in, and the engineer may paste this anywhere.
export function repositoryBuild(build: BuildInfo, key: string, root: string, repo: { name: string; path: string; mrTemplate: string | null }): RepositoryBuild {
  const file = mrDescriptionFile(key, repo.name);
  const mrCreate = build.mrCreate === null ? null : `cd ${shQuote(repo.path)} && ${glabCreate(build, join(root, file))}`;
  return { ...repo, mrDescriptionFile: file, mrCreate };
}

// `filesAt`: the config root, given in a workspace, where the command runs from a repository below it (or the root itself).
export function buildInfo(t: Ticket, tracker: TrackerConfig, type: IssueType | undefined, codeHost: CodeHostConfig | undefined, filesAt?: string): BuildInfo {
  const conv = codeHost?.conventions;
  const typeWord = type?.branchType ?? slugify(t.issueType || "task");
  const branch = safeBranch(fill(conv?.branchPattern ?? "{key}-{slug}", { key: t.key, slug: slugify(t.summary), type: typeWord }));
  const title = fill(conv?.titlePattern ?? "{key}: {summary}", {
    key: t.key,
    summary: t.summary.replace(/\s+/g, " ").trim().slice(0, 120),
    type: t.issueType,
    commitType: commitTypeOf(type),
  });
  const labels = conv?.labels ?? [];
  const reviewers = conv?.reviewers ?? [];
  const descFile = mrDescriptionFile(t.key);
  const targetBranch = conv?.targetBranch ?? null;
  const command = { branch, title, targetBranch, labels, reviewers };
  const mrCreate = codeHost ? glabCreate(command, filesAt === undefined ? descFile : join(filesAt, descFile)) : null;
  const readOnly = tracker.server.readOnly;
  return {
    branch,
    title,
    targetBranch,
    labels,
    reviewers,
    mrTemplate: conv?.mrTemplate ?? null,
    transitions: { start: readOnly ? null : (type?.transitions.start ?? null), review: readOnly ? null : (type?.transitions.review ?? null) },
    readOnly,
    planFile: planFile(t.key),
    mrDescriptionFile: descFile,
    mrCreate,
  };
}
