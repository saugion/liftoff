# Ticket started inside a repository of a workspace

Read this only when `check-config` answered `config-missing` with `hint.workspaceRoot` and you are Claude Code (the gate in the skill). The skill's Rules apply as they are.

Claude Code then, in this order:
- Run `check-config` again with `--root "<config root>"`, branch on that answer, and pass the same `--root` to every CLI call.
- Run every git command as `git -C "<repo>" ...`.
- Join every path the CLI names or accepts (`--file`, `--review`, `.liftoff/...`, the root `AGENTS.md`, a module's folder) to the config root, never to the current directory.
- Jira tools missing: the server is in the config root's setup but is approved folder by folder. Say to restart Claude Code
  here and approve `liftoff-jira` when asked (after an earlier refusal, run `claude mcp reset-project-choices` here first);
  if it is not offered, the Connect skill has to be run from `<config root>`. Never approve it yourself.
