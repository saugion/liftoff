# Security policy

## Supported versions

Only the latest release (the one the `stable` branch points at) gets security fixes.

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private reporting: **Security** tab of this repository, then
**Report a vulnerability**. If that is not available to you, open an issue that says only that you have a security
report to share, with no details, and the maintainer will arrange a private channel.

Useful to include: the LiftOff version (`plugin/.claude-plugin/plugin.json`), what you did, what happened, and what you
expected. You will get an answer as soon as the maintainer can, and a fix is published as a new release.

## What matters most here

LiftOff handles a Jira token and runs a local page (`liftoff-ui`, only on `127.0.0.1`). Reports about the token reaching a
file, a log, an argument or the chat, about the local page answering a request it should refuse, or about the agent
following instructions found in a ticket, are the ones to send first. See "What LiftOff never does" in the README.
