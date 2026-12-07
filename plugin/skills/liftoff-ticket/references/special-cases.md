# Ticket: the cases most batches never meet

Read the section for the case that holds, and only that one. The skill's Rules apply as they are.

## Break down an epic

the epic must be one of the stream's `epics` or one the person names. Call
`jira_get_issue` (`fields="*all"`, `expand=renderedFields`), save the JSON to `.liftoff/tmp/<KEY>.json` (make sure
`.liftoff/.gitignore` holds `*`), run `parse-ticket` on it and show what the reading map found. Read the root
`AGENTS.md` and the `AGENTS.md` of `streams[].module` for the technical shape, ask the person in **one round** for
scope gaps, then propose the split as a short list (title, type, one line) and take edits before you draft.

## A type with a jiraType

A type can carry a `jiraType` (the team's own name for a kind of ticket that Jira only knows as another type, such as `e2e`
created as a `Task`): put the team's name in `type`; `draft-tickets` creates it as the Jira type and adds the label `liftoff-<name>` itself,
which is how Plan recognises it later. Never add that label yourself.

## Work that touches two projects

Which project a module belongs to: the project of the stream whose `streams[].module` it is, else `tracker.project`; if the
person leaves the choice to you, apply this and say so. A ticket lives in one project, so a piece of work that touches a
module of a stream and a module of the team's own project is **two tickets, one per project, and two drafts files** (the
file names its `project` once) (`draft-tickets` rejects the mix with `module-in-stream` or
`module-wrong-project`): say so and split it, repeating the shared context in both. In a split, each ticket names the other by its summary and project ("the endpoint is the ticket *<summary>* in BLS"), never with a
placeholder key.

## After creating (a split, or a `registerInStream` epic)

If you split a piece of work, once both exist offer to put each ticket's key in the other's description with
`jira_update_issue` (you created both, so this is allowed; show the two new descriptions and apply only on the person's yes).

For a ticket whose `registerInStream` is a stream id (an epic
created in a stream), say that the stream's `epics` list in `liftoff.yaml` does not have its key yet, show the diff
that adds it, and apply it only if the person approves; the file is committed and shared, so tell them to commit it
or hand it to the lead. Never edit the config silently.
