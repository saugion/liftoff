import { createInterface } from "node:readline";
import { resolve } from "node:path";
import { handleLine } from "../mcp/brain.js";
import { run } from "./main.js";

const argv = process.argv.slice(2);

if (argv[0] === "brain-mcp") {
  // `liftoff brain-mcp [--root <dir>]`: an MCP server on stdin and stdout until the host closes stdin. Read-only.
  const at = argv.indexOf("--root");
  const root = resolve(process.cwd(), at >= 0 && argv[at + 1] ? argv[at + 1]! : ".");
  const rl = createInterface({ input: process.stdin });
  rl.on("line", (line) => {
    const reply = handleLine(line, root, (a) => run(a, root));
    if (reply !== undefined) process.stdout.write(reply + "\n");
  });
} else {
  const result = run(argv, process.cwd());
  process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.exitCode;
}
