# AGENTS.md — LiftOff

> Instructions for AI coding agents working on this repository, whichever agent you use. `CLAUDE.md` only imports this
> file: edit this file, not that one.

## Overview

LiftOff turns a repository into an AI-native one: a Claude Code plugin (skills plus a Node CLI) that connects Jira and
GitLab, writes tickets on templates, plans, builds, and keeps a team wiki. See `README.md` and `docs/HANDOFF.md`.

## Commands

| Task | Command |
|---|---|
| Install | `npm ci` |
| Build (typecheck, bundle, regenerate `plugin/`) | `npm run build` |
| Test (unit and end-to-end, about 3 minutes) | `npm test` |
| Lint and format check | `npm run lint` (`npm run format` fixes formatting) |

Node 24.24 or newer, and git.

## Rules that always apply

- `plugin/bin/*.mjs` and `plugin/THIRD_PARTY_NOTICES` are generated and committed. Never edit them by hand. After a
  change to `src/`, `ui/` or `schema/`, run `npm run build` and commit the regenerated files in the same commit.
- A skill (`plugin/skills/*/SKILL.md`) and the CLI move together: tests fail when a skill stops naming a CLI code, key or
  tool. Change one, run the whole suite.
- Never commit secrets. Never skip or delete a test, add a suppression or lower a threshold to get green.
- Do not hand-edit version numbers: releases are made by `npm run release x.y.z`, a separate `release: vX` commit.

## Conventions

- One logical change per pull request, one commit per pull request, branched from `main`, never stacked. Pull requests are
  merged with rebase and merge, so each commit must stand on its own and leave CI green.
- Say what changed and how you checked it. A bug fix comes with a test that fails before the fix.
- Reasoning and decisions: `docs/design-notes.md`, `docs/decisions/DECISIONS.md`.

## Key paths

| Path | Purpose |
|---|---|
| `src/` | CLI and library code (`brain/`, `handbook/`, `plan/`, `render/`, `config/`, `cli/`) |
| `plugin/skills/` | the skills (`SKILL.md` plus `references/` and `assets/`) |
| `schema/liftoff.schema.json` | config schema |
| `test/` | tests; `test/e2e/` runs against a fake Jira and glab |
| `docs/` | handoff, decisions, design notes |

## Agent files

`CLAUDE.md` holds only `@AGENTS.md`.
