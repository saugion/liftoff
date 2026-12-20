# LiftOff: handoff

Repo: https://github.com/saugion/liftoff · Last update: 2026-12-09 · Current version: **`0.10.0`** (released: build from a clean install, tests, tag, push `main` then the tag; teams follow the `stable` branch, which the release check moves to the tag once it is green). What each release changed: `CHANGELOG.md`.

## Where we are

Built: **Init (the guided setup and the control panel), Connect, Ticket flow (with epics), work streams, Plan, Build, Brain** (wiki, lessons, handbook), the `build.git` team option, and **folders holding several repositories** (setup, planning and building, from 0.8 and 0.9). Everything is covered by more than 2,000 automated tests (2,292 passed and 17 skipped at the last run on Node 22; the skips depend on the machine: shells, `chmod`, Node 24), including end-to-end runs (`test/e2e/`) against a fake Jira, a fake `glab` and a real git remote. **Nothing has run against a real Jira Data Center, a real GitLab or a real team.** The pilot was pinned to `v0.3.0`: everything from 0.4 to 0.10 (brain, lessons, handbook, the guide and panel, workspaces) has not been piloted.

| Piece | Where |
|---|---|
| Config schema, hashes, connectors, streams, `build`, `workspace`, `brain`, `practices` | `src/config/`, `schema/liftoff.schema.json` |
| CLI (`validate`, `check-config`, `render`, `connect-info`, `parse-ticket`, `plan`, `draft-tickets`, `brain-*`, `lesson-*`, `handbook-*`, `clean-review`, `pilot-metrics`) | `src/cli/`, `src/plan/`, `src/connect/`, `src/brain/`, `src/handbook/` |
| Setup guide and control panel (a local page, `liftoff-ui`) | `ui/` |
| Skills: `liftoff-init`, `-connect`, `-ticket`, `-plan`, `-build`, `-brain`; subagent `liftoff-reviewer` | `plugin/skills/`, `plugin/agents/` |
| Shipped bundles (committed, must equal a fresh build) | `plugin/bin/liftoff.mjs`, `plugin/bin/liftoff-ui.mjs` |
| Reasoning behind the design | `docs/design-notes.md` (the per-module specs were removed; they are in git history up to commit 79ab5e3) |
| Decisions the agent took alone, to review | `docs/decisions/DECISIONS.md` and the notes next to it |

## Releases, in one line each

- **0.10.0**: Linux and Windows (token in `LIFTOFF_JIRA_TOKEN`), the Build, Plan and Ticket skills read their rare cases from `references/` only when needed, `stable` moves by itself after the release check, Biome in CI.
- **0.9.0**: Build works in a folder of several repositories (same branch in each, one commit per section, one merge request per repository, resume from git).
- **0.8.0**: a folder of several repositories can be set up, shared and planned in (`workspace.exclude`, `Repository:` line in plans).
- **0.7.x**: the control panel sets a project up like the guide; installs follow the `stable` branch; setup page offered by itself when a setup has gaps.
- **0.6.0**: the guided setup (PO part, then TL part, each saved to its own branch after a yes); `0.5.0` was never tagged and ships inside it (PO review of tickets, `practices`, the handbook, `verify-first`, `clean-review`).
- **0.4.0**: project brain (wiki with verified quotes) and the lessons loop.
- **0.3.0**: Plan, Build, Ticket flow, work streams, `build.git`. **0.2.0**: Connect.

## Real-agent smoke runs

Agents have followed the skills against the fakes (`.claude/skills/smoke-test`): Connect lead and member, Plan then Build (assisted), Init, Ticket (epic with story and bug, a stream), the brain and lessons (S1-S14), Plan and Build with `verify-first` and `clean-review`, and Build across repositories from the folder and from a repository. Results and fixes: `docs/decisions/DECISIONS.md`. **Left:** Build in `manual` mode on a stream ticket, a teammate blocked by a required change, an epic breakdown. How to run them: the last section of `docs/pilot-checklist.md`.

## What is left

- **The pilot** (the README's "Pilot" section): run Init, Connect (lead and member), Ticket, Plan and Build on a real Jira DC and GitLab, in Claude Code and in VS Code Copilot. The manual checklist, with the open questions only the pilot can answer, is `docs/pilot-checklist.md`.
- **The brain over MCP** (read-only `search` and `get` for hosts without a shell): `docs/brain-mcp.md`.
- **Memory and search choices** (what is kept, deferred and not adopted): `docs/decisions/DECISIONS.md`, "Memory and search".
- **Open decisions** (top of `docs/decisions/DECISIONS.md`): where the plan file lives, one ticket per project for work across a stream and a team module, the assumed shape of `jira_get_issue` / `jira_create_issue` results.
- **Not built:** Jira Cloud, GitHub, token storage outside the macOS Keychain, the MCP wrapper for chat clients (Claude Desktop), `doctor`, sprint support, stream deadline/WIP warnings, a target branch per repository in a workspace, a company-wide config. Close was dropped on purpose: the merge request and the ticket's lane belong to the engineer.
- **Decision rule for the pilot:** if after 4 weeks fewer than half of the group uses Build, revisit the product before adding anything.

## How to work on it

The short rules for agents are in `AGENTS.md` (`CLAUDE.md` imports it).

- `npm ci`, `npm run build` (typecheck, bundle, regenerate `plugin/`), `npm test` (unit and e2e). CI checks that the committed `plugin/` equals a fresh build.
- Look at an end-to-end run: `LIFTOFF_E2E_DIR=<dir> npm test` keeps each run's repos, logs and `tickets.json` there.
- Try everything with no real Jira: `scripts/fake-setup.sh` (`docs/fake-jira.md`).
- Release: a published tag is immutable (a ruleset blocks updating or deleting `v*` tags), and teammates pin to it or follow `stable`. `npm run release x.y.z` bumps both versions, builds from a clean install, tests, commits and tags; pushing stays manual.
- Keep a skill and the CLI in step: tests fail when a skill stops naming a CLI code, key or tool.
