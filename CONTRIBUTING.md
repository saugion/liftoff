# Contributing

Agents: the same rules, short, are in [`AGENTS.md`](AGENTS.md).

Thanks for helping. A few rules keep the repository reviewable.

## Set up

```bash
npm ci
npm run build   # type check, bundle, regenerate plugin/
npm test        # unit and end-to-end tests (about 3 minutes)
npm run lint    # Biome: formatting and no floating promises (`npm run format` fixes the formatting)
```

Node 24.24 or newer, and git. CI runs Node 24 and 26 (the latest patch of each). Use 24.24 or newer: earlier releases have known security fixes missing.

## The committed `plugin/` is generated

A plugin installed from git runs no build, so `plugin/bin/*.mjs`, `plugin/THIRD_PARTY_NOTICES` and the other generated
files are committed. CI fails when they differ from a fresh build. If you change `src/`, `ui/` or `schema/`, run
`npm run build` and commit the regenerated `plugin/` files **in the same commit**. Never edit them by hand.

## Skills and the CLI move together

A skill (`plugin/skills/*/SKILL.md`) and the CLI must stay in step: tests fail when a skill stops naming a CLI code, key
or tool. When you change one, run the whole suite.

## Pull requests

- One logical change per pull request, and one commit per pull request: they are merged with rebase and merge, so each
  commit must stand on its own and leave CI green.
- Branch from `main`. Do not stack pull requests on each other.
- Say what changed and how you checked it. Add a test for a bug you fix (it should fail before the fix).

## Releases

Maintainers only. Put the `## x.y.z` entry in `CHANGELOG.md` with a normal PR, then run the **Release** workflow (Actions
tab, or `gh workflow run release.yml -f version=x.y.z`). It runs `npm run release x.y.z` (see `scripts/release.mjs`: bump
both versions, clean install, build, tests, commit, tag), pushes `main` and the tag, and starts the release check on the
tag, which moves `stable` to it by itself once it is green (fast-forward only). A published tag is immutable. From a
laptop, `npm run release x.y.z` still works and pushing stays manual.

## Security

Report vulnerabilities privately, see [`SECURITY.md`](SECURITY.md).
