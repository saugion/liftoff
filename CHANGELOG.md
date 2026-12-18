# Changelog

Releases 0.1 to 0.3 are described by their tags (`v0.1.0`, `v0.3.0`) and by `docs/decisions/DECISIONS.md`.
`0.5.0` was never tagged: its content (below) ships in `0.6.0`.

## 0.11.0

LiftOff now requires Node 24.24 or newer, for the December 2026 Node security releases. Node 22 is no longer supported.

- Breaking: `engines`, the skills' `node --version` check, the README, CONTRIBUTING and the fake Jira image
  (`node:24.24-bookworm-slim`) name 24.24 as the minimum, where 0.9.0 said 22.12. Update Node on every machine and server
  that runs LiftOff: a Node older than the December releases misses their security fixes.
- CI tests the latest patch of Node 24 and of Node 26.
- `0.10.0` was never tagged: its content (below) ships in `0.11.0`.

## 0.10.0

LiftOff now runs on Linux and Windows, and the Build, Plan and Ticket skills load less text per run.

- The Jira token can be given with `LIFTOFF_JIRA_TOKEN` where there is no keychain (only macOS has one). The launcher
  and `connect-info` stop pointing at a keychain or `brew` off macOS: `credential.keychain` is `null` there, and the
  uv and glab install hints are web addresses. The Connect skill offers only the variable, and the control panel shows
  a note with the instruction instead of a token field. Jira Data Center only; a secret store for Linux and Windows is
  not part of this release.
- Fix: the control panel decoded a Jira answer chunk by chunk, so a character split across two chunks (project or ticket
  names with `ü`, `à`, `日`) came out as a replacement character. The bytes are now decoded once, and the size cap counts
  bytes.
- Fix: a Bug's acceptance criteria are written into the field its reading map names, so Plan reads them back (no more
  `no-acceptance-criteria` for a Bug created by Ticket).
- Ticket: a criterion inferred from steps or scenarios the person gave is an assumption; modules are set only when the
  person named one, or when `connect-info` lists exactly one and the work is code. The nudge writes no review file, and
  the wording of assumptions and of `jiraType` questions is tighter.
- Build, Plan and Ticket: the steps of cases most runs never meet (verify-first, lessons, clean-review, brain ingest,
  workspace entry, off-path cases, epic breakdown, PO review modes) moved word for word into `references/` files, read
  only when their gate holds. Build's `SKILL.md` goes from about 4,500 to about 2,750 words, Plan's from 2,864 to 2,032,
  Ticket's from 3,284 to about 2,960. The Build dry-run now says that a checks-only section makes no commit.
- The release check moves `stable` to the tag by itself once it is green (fast-forward only).
- Biome checks formatting and floating promises in CI (`npm run lint`, `npm run format`); the panel's setup logic moved
  out of `ui/server.ts` into `ui/setup.ts`. No behaviour change.
- Actions are pinned by SHA, Dependabot runs weekly, and `SECURITY.md` and `CONTRIBUTING.md` were added.

## 0.9.0

Build now works in a folder holding several repositories. A monorepo behaves as before.

- The same branch name in every repository the plan changes, one commit per section in that section's repository, one
  push preview and one merge request per repository. Each description names the others. You open the merge requests.
- Everything is checked in every repository before the first write. A change in a repository the section does not name
  stops Build. At the first failed push it stops and says what is pushed. A stopped build resumes from git.
- `parse-ticket` in a workspace also answers `build.repositories`, one entry per repository with its template,
  description file and merge request command. The command starts with `cd` into the repository.
- The merge request template is looked up in each repository, then in the folder.
- `clean-review` in a workspace reads one result per changed repository: a criterion is met with at least one `yes` and
  no `no`.
- Plan asks, when a plan changes several repositories, whether one merge request has to be merged first, and writes a
  `Merge order:` sentence. Nothing enforces it.
- Build can start inside a repository (Claude Code) only when the plan changes that repository alone.
- The Build skill now allows itself to read its own reference files, where the workspace steps are: without that,
  Claude Code asks, and a run that cannot ask stops.
- Not in this release: the wiki and handbook steps of Build in a workspace (run the Brain skill from the folder), and a
  target branch per repository.

## 0.8.0

A folder holding several repositories can now be set up, shared and planned in. Building and merge requests still work
in one repository only.

### Sharing the setup of a folder of repositories

- Applying the setup (the technical lead's part of the guide, or the control panel) writes the plugin switch in each
  repository's `.claude/settings.json`, so an agent started inside one has LiftOff. Only what is missing is added.
- Both pages list, per repository, what LiftOff wrote that is not committed, what may hold changes of yours (never in
  the commands), what `.gitignore` keeps out, and the branch. With a ticket key they show the commands for one branch,
  commit and push, chained so that nothing runs after a failed step. No command while a merge or rebase is unfinished,
  or when an existing branch makes the new name impossible, and no push line without an `origin`. A settings file that
  cannot be read is named in its repository's entry. LiftOff runs none of them.
- A repository can be left out, on both pages: LiftOff writes nothing in it, the instruction files of its modules
  included (`liftoff render` too). New section `workspace.exclude` in `liftoff.yaml`, needs
  `plugin.version` 0.8.
- The product owner's part of the guide now writes nothing inside the repositories.
- Building across several repositories is still not supported: Build stops there, and now names the repositories the
  plan changes and what you can do.

### Planning in a folder of repositories

- Plan, Build and Ticket can start inside a repository (Claude Code): `check-config` reports the setup one folder up as
  `hint.workspaceRoot`. Plan and Build stop when the shared rules were not loaded there, and say how to turn them on.
  GitHub Copilot, Connect and Brain are started from the folder.
- Every plan section names its repository on a `Repository:` line (`.` is the configuration repository, `none` a
  section that changes nothing). A missing or wrong line is refused with the repositories it could be. `parse-ticket`
  and `plan` report which module is in which repository, and the merge request command names its description file by
  its full path.
- **After the update, a plan already approved in a folder of repositories is refused until its sections have their
  `Repository:` lines.** A monorepo does not change.
- The setup adds `../.liftoff` to `permissions.additionalDirectories` of each repository, so that Plan and Ticket can
  write there from inside it.
- With the project brain, each repository also gets the rule that keeps the brain's original sources read-only.

### Smaller changes

- The setup guide says what its Labels field is for: labels added to every merge request.

## 0.7.1

### The setup page, without a terminal

Found on a real project: a half-filled setup made Init ask technical questions in the chat instead of showing the page.

- Before applying a setup this computer never applied, Init offers the page when the Jira has no ticket type, or the folder holds several
  repositories and is not one itself. `check-config` reports it as `hint.setupGaps`. A complete setup asks nothing, as before, and a teammate who cloned a committed one is only
  told what to pass on to the lead.
- Say "open LiftOff" to see or change the setup: Init starts the page and gives the link. Nobody has to type a command.

### Updating gets easier

- LiftOff is installed from the `stable` branch, which follows the latest release, so an update is two commands, or none with Claude Code's
  auto-update. A version tag never moved: whoever installed from one had to remove it and add the next.
- New projects get `"ref": "stable"` in `.claude/settings.json`. A project that names a tag keeps it until someone changes that value.

## 0.7.0

### The control panel sets a project up like the guide

Found on the first run on a real project (a folder of repositories).

- A first setup in the control panel starts from what the folder shows (parts of the code, languages, GitLab host) and from the guide's defaults. It
  asks for what the guide asks for: a Jira, its project and at least one ticket type, with the default templates.
- The control panel takes the Jira token (kept in the keychain, never in the draft), lists the projects to pick from, and offers to save the files to a branch.
- Applying creates what the guide creates: missing `AGENTS.md` files and `CONSTRAINTS.md`, `.claude/settings.json`, the Jira MCP entry, the project brain
  when just switched on. Both pages say first which files they will create. A missing module `AGENTS.md` is no longer an error there.
- A config that was saved but not applied can be applied again with nothing changed.
- When `LIFTOFF_JIRA_TOKEN` is already set, both pages say so and ask for no token: nothing is saved in the keychain unless you choose to type a
  different one (the variable still wins while it is set). A refused token from the variable is named as such.
- A pasted GitLab address (`https://...`, a clone URL) is accepted: the config keeps the host. In a folder of repositories that is not one itself, the host
  comes from theirs when they agree.
- An empty `AGENTS.md` or `CONSTRAINTS.md` counts as missing. A hand-written `CLAUDE.md` that only says `@AGENTS.md` is no longer a conflict.

### Fixed

- Changing the product owner's ticket review in the control panel no longer lowers the plugin version the config asks for.
- A settings file that is not plain JSON (comments, a trailing comma, a typo) is no longer overwritten, in `.claude/settings.json`, `.mcp.json`,
  `.vscode/mcp.json` and `.vscode/settings.json`: 0.6.0 read it as empty and wrote over it. It is now left as it is, and both pages show what to add by hand.

### A folder of several repositories

- Both pages say that LiftOff is made for one repository, and that building and merge requests do not work across several yet.
- On a yes they make the folder a repository for the configuration only: `git init`, a `.gitignore` that ignores everything except the files LiftOff
  writes, and the clone addresses (no password or token) in `WORKSPACE.md`. Nothing is committed or sent, and the repositories are not touched. "Skip" is remembered.
- In a repository with no commit yet, the save is its first commit, on the current branch, instead of a new setup branch.
- The save lists the files that live in other repositories and are still to be committed there, and the files `.gitignore` keeps out.
- Build stops in such a configuration repository instead of branching there while the code is elsewhere; Init no longer offers a plain `git init` in a
  folder of repositories.

## 0.6.0

### A guided setup, product owner first, then the technical lead

- The Init skill no longer interviews: for a new project it starts `liftoff-ui`, which now ships in the plugin (`plugin/bin/liftoff-ui.mjs`).
  The first person (a PO) describes the project, connects Jira, picks the ticket types and their templates; a second (the TL) confirms modules,
  assistants, git mode, GitLab and the quality bar. Everything else is detected or defaulted. Each part ends with a save to a new branch
  (`liftoff/setup-po`, `liftoff/setup-tl`), pushed after the person's yes. See `docs/decisions/DECISIONS.md` 63-71.
- The token is entered in the page once and kept in the keychain (or lives in `LIFTOFF_JIRA_TOKEN`). A Jira whose certificate the computer does not
  know is never trusted by file (the real `mcp-atlassian` ignores them): see the "Removed" bullet below.
- New `project.setup` (`po` | `done`) in `liftoff.yaml`. New `docs/fake-jira.md` and `Dockerfile.fake-jira`: a fake Jira in Docker to try all of it.
- The plugin is now two bundles (limit 2 MB). The panel's guard test allows two named exceptions (`ui/connect.ts`, `ui/persist.ts`).
- After the first walk-through (PO, TL, member), see `docs/decisions/DECISIONS.md` 72-81: the PO picks the Jira project from a list; the page can be
  left and reopened (Back everywhere, "not saved yet", the save offered again); the root `AGENTS.md` follows the technical lead's modules; the stack
  is told once; `commitType` and `{commitType}` for titles like `fix(PROJ-123): ...`; ticket types the team names itself (`jiraType`, recognised again by
  the label `liftoff-<name>`), addable and editable by the PO and the TL in the page and later in the control panel; Copilot's three homes; after Init a
  teammate is sent to Connect. The Jira key is in the Keychain or in `LIFTOFF_JIRA_TOKEN`, nothing else.
- Removed: the certificate-trust mechanism (`.liftoff/ca`, the "trust" button, the launcher's extra lines): the real `mcp-atlassian` ignores it. A local
  test Jira gets one click to skip the check; any other address is told what to do.
- After an independent code review: saving the setup is safer (only the files the guide wrote, from where the person is unless they have unshared commits,
  put back if a step fails, works from a subfolder of a repository); a team-named type is recognised by its label in every command, not only `parse-ticket`;
  nothing is written through a link that leaves the project, and a failure after `liftoff.yaml` restores it; module ids from folder names are valid ids; the
  control panel offers the Jira projects for a stream and keeps buttons off while an input signals an error; the technical lead decides the project brain in the guide.
- Not checked: a real browser, a real Jira, Copilot CLI and IntelliJ, the macOS Keychain. See the pilot checklist.

### Faster lookups in the brain

- Each row of `brain/index.md` now carries the page's `updated` date and `module`, so the agent can pick pages without opening them.
  An existing `index.md` shows as `index-stale` once: run `brain-index --write`.
- `brain-index --write --hook` never fails (no brain or a broken one is a silent exit 0), for a Stop hook that keeps the index fresh.
  The plugin ships no hooks, so the repo opts in: the Brain skill's Setup gives the snippet for `.claude/settings.json`.

## 0.5.0 (2026-11-20)

### The PO decides, the agent writes (Ticket)

- The Ticket skill asks the why and the out-of-scope before it drafts (Epic and Story: both; Task: the why; Bug: none), writes the answers in
  the person's words, lists everything it added as numbered assumptions the person answers, and leaves what nobody decided as `_TBD_`.
- `draft-tickets` takes `po` per ticket and `--review`, answers `ready`, and with `--approve` records a local counter (`ticket-reviewed`).
  `parse-ticket` returns `openPoints` and `practices`; Plan stops on a `_TBD_`.
- New `practices` section (`ticket-po-review: on | nudge | off`) and `pilot: { metrics }`; new command `pilot-metrics`.

### The living handbook (opt-in: `brain.handbook`, plugin 0.5)

- Thirteen shipped pages (eleven practices, two stubs) copied into the team's repo with their origin and fingerprint; `handbook-init`,
  `handbook-status`, `handbook-update`, `handbook-retire`, `handbook-seen`; findings in `brain-check`; a generated index.
- `verify-first` (a check per acceptance criterion, seen to fail first) and `clean-review` (a read-only reviewer with a clean context), both off
  by default; `parse-ticket` numbers the criteria, `plan` reports `verify`, new command `clean-review`, new subagent `liftoff-reviewer`.
- Context hygiene warnings in `brain-check` (`context-size`, `skill-size`, `skill-model`, `import-no-saving`, `hook-count`, `mcp-count`, `emphasis`).
- The control panel edits `practices.ticket-po-review`.

Nothing here has been piloted. See `docs/decisions/DECISIONS.md` (44-57).

## 0.4.0 (2026-11-19)

### Project brain (opt-in: `brain` in `liftoff.yaml`, needs `plugin.version` 0.4)

- A shared wiki in the repo (`brain/`: `raw/` sources written only by the CLI, `wiki/` pages with verified quotes, `log/`,
  a generated `index.md`) and a personal layer (`.liftoff/brain/`, never committed).
- New commands: `brain-init`, `brain-source`, `brain-index`, `brain-check`; `parse-ticket` returns `brain`; `--write` and `--kind`.
- New skill `liftoff-brain`: Setup (the lead), Ingest (three approvals), Query, Health check, Retract, Personal notes.
- Init creates the local structure on a teammate's machine; Plan reads the brain; Build offers an ingest as a separate commit.

### Lessons loop (opt-in: `brain.lessons` in `liftoff.yaml`)

- New `brain.lessons` section (`capture`, `promoteAfter`, `maxRules`, `reviewAfterDays`, `metrics`), part of the `brain` hash.
- New commands: `lesson-add`, `lesson-list`, `lesson-promote`, `lesson-metrics`; `brain-source --kind lesson`;
  `parse-ticket` returns `brain.lessons`.
- `brain-check` also reads the "Team lessons" blocks (broken block, too many or too long rules, a rule that lowers the
  bar, duplicates, rules due for review, credentials, instruction-shaped rules).
- The Brain skill has a Lessons mode (`references/lessons.md`): list, pick, diff, two approvals, never pushes.
- Plan and Build record a correction as a personal lesson in one line; Plan lists your past corrections as reminders.
- Pilot metrics, local only, with a summary that carries no ticket key, rule, path or name.
