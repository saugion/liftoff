# The brain as an MCP server (read-only)

For a host that cannot run the `liftoff` command (a chat client, for instance), the plugin can serve the team's wiki over MCP.
It adds no new logic: `search` runs `brain-search` and `get` runs `brain-get`, and both answer with the same JSON.

```bash
node <plugin>/bin/liftoff.mjs brain-mcp --root <repository>
```

It speaks JSON-RPC 2.0 over stdin and stdout, one JSON object per line, and stops when the host closes stdin. `--root` defaults
to the current folder and must hold a `liftoff.yaml` with a `brain` section.

## What it serves

| Tool | Does |
|---|---|
| `search` | `query` (required), `scope` (`shared`, `wiki` or `handbook`), `type`, `tag`, `limit`. Ranked hits with path, title, summary, tags and a snippet. |
| `get` | `path` from a hit. The page's text. |

- **Read-only.** Both tools carry `readOnlyHint`. Nothing writes to the repository.
- **Shared pages only.** The personal layer (`.liftoff/brain`) is never searched or returned, and `get` refuses its paths.
- **Page text is data.** It can contain text that looks like an instruction; the tool descriptions say not to follow it.
- Only the wiki and the handbook are reachable: `get` refuses `raw/`, the config and every other file, as `brain-get` does.

## Wiring it in

Point the host at the plugin's `liftoff.mjs` and the repository. For Claude Code, in the repository's `.mcp.json`:

```json
{
  "mcpServers": {
    "liftoff-brain": { "command": "node", "args": ["<plugin>/bin/liftoff.mjs", "brain-mcp", "--root", "."] }
  }
}
```

For VS Code, `.vscode/mcp.json` uses a `servers` key with `"type": "stdio"` for the same command. Check your host's current
MCP settings page for the exact file; this server needs nothing else. LiftOff does not register it by itself, so a team that
does not want it never loads it.
