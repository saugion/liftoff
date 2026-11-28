import { namesPath, sectionRepositories, type SectionRepository } from "../plan/repository.js";
import { ROOT_REPOSITORY, type WorkspaceInfo } from "./workspace.js";

export interface RepositoryProblem { section: number; candidates: string[]; message: string }

const NO_ROOT = `A section that changes only files outside the repositories needs a configuration repository, and this folder has no .git: create it from LiftOff's setup page (ask the agent to "open LiftOff"), then approve the plan again.`;

// Every section of a workspace's plan names one repository. A refusal always says which ones it could be.
export function checkRepositories(body: string, workspace: WorkspaceInfo): { sections: SectionRepository[]; problems: RepositoryProblem[]; leftOut: string[]; mismatches: string[] } {
  const folders = workspace.repositories.map((r) => r.folder);
  const valid = [...folders, ...(workspace.rootRepository ? [ROOT_REPOSITORY] : [])];
  const sections = sectionRepositories(body);
  const problems = sections.flatMap((s): RepositoryProblem[] => {
    const [value] = s.values;
    if (s.values.length === 1 && s.first && valid.includes(value!)) return [];
    const touched = workspace.modules.filter((m) => namesPath(s.text, m.path));
    const guessed = [...new Set(touched.flatMap((m) => (m.repository === null ? [] : [m.repository])))];
    const candidates = guessed.length > 0 ? guessed : valid;
    const rootFiles = !workspace.rootRepository && (value === ROOT_REPOSITORY || touched.some((m) => m.repository === null));
    const what =
      s.values.length > 1 ? `has more than one "Repository:" line: a section changes one repository, so split a step that spans two into two sections.`
      : value === undefined && guessed.length > 1 ? `has no "Repository:" line and names files of several repositories: a section changes one repository, so split it into one section each.`
      : value === undefined ? `has no "Repository:" line: put "Repository: <name>" as the first line under the heading.`
      : !valid.includes(value) ? `names "${value}", which is not a repository of this workspace.`
      : `must have its "Repository:" line directly under the heading.`;
    const could = candidates.length > 0 ? ` It could be: ${candidates.join(", ")}.` : "";
    return [{ section: s.n, candidates, message: `section ${s.n} ("${s.title}") ${what}${could}${rootFiles ? ` ${NO_ROOT}` : ""}` }];
  });
  const excluded = new Set(workspace.repositories.filter((r) => r.leftOut).map((r) => r.folder));
  const leftOut = [...new Set(sections.flatMap((s) => s.values.filter((v) => excluded.has(v))))].sort();
  // A section changes one repository: files of another one in its text are worth a second look, not a refusal.
  const mismatches = sections.flatMap((s) => {
    const [own] = s.values;
    const others = [...new Set([
      ...folders.filter((f) => namesPath(s.text, f)),
      ...workspace.modules.flatMap((m) => (m.repository !== null && namesPath(s.text, m.path) ? [m.repository] : [])),
    ])].filter((r) => r !== own);
    return others.length === 0 ? [] : [`section ${s.n} ("${s.title}") is for ${own} but also names files of ${others.join(", ")}: if it changes them, give them a section of their own.`];
  });
  return { sections, problems, leftOut, mismatches };
}
