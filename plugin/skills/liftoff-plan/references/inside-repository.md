# Plan started inside a repository of a workspace

Read this only when `check-config` answered `config-missing` with `hint.workspaceRoot` and you are Claude Code (the gate in the skill). The skill's Rules apply as they are. It is the one file you read before the shared-rules check.

Claude Code then, in this order:
- Run `check-config` again with `--root "<config root>"`, branch on that answer, and pass the same `--root` to every CLI call.
- Run every git command as `git -C "<repo>" ...`.
- Join every path the CLI names or accepts (`build.planFile`, the brain paths, `--file`, `.liftoff/...`, the config root's `AGENTS.md` and `CONSTRAINTS.md`) to the config root, never to the current directory.
- Jira tools missing: the server is in the config root's setup but is approved folder by folder. Say to restart Claude Code
  here and approve `liftoff-jira` when asked (after an earlier refusal, run `claude mcp reset-project-choices` here first);
  if it is not offered, the Connect skill has to be run from `<config root>`. Never approve it yourself.

**Shared rules** (only when the config root is not the folder you started in). Open no file first: look at the instructions
already loaded in this session for the content of `<config root>/AGENTS.md` (each loaded file is listed with its path).
Anything you get through a tool, a file read, a search or a command, does not count as loaded, so never print, read or
search that file. LiftOff's setup always writes it: if its content is not among the loaded instructions, stop and say: the
team's shared rules are not loaded here; run `claude` in this repository, open `/config`, turn "External CLAUDE.md includes" on, `/exit`, start again, and run
this skill once more. Do nothing else until then.
