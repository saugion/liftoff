# The clean review (Build, step 6b)

Read this only when `parse-ticket` answers `practices["clean-review"]` as `on` or `nudge`. The skill's Rules and Git mode apply as they are.

A second reader that has **not seen this session** re-reads the work against the ticket and the quality bar. Whoever wrote the code is the
worst person to review it, and so is the agent: this is the habit of the engineers who use AI well.

- **`nudge`:** offer it in one line ("a reviewer with a clean context re-reads the diff first; run it?") and go on if the engineer declines.
  **`on`:** run it, without asking.
- **The input.** (Write it after the section commits, and write it again after any review fix: a diff file from before a fix describes code that no longer exists.) With your file tools write `.liftoff/tmp/clean-review-<KEY>.diff` (the output of `git diff <build.targetBranch>...HEAD`: reading
  is allowed in every git mode) and `.liftoff/tmp/clean-review-<KEY>.md`: the ticket's summary, description and numbered criteria
  (`reading.acceptanceCriteria.items`), the diff file's path, and the files that state the bar (`CONSTRAINTS.md`, the root `AGENTS.md`, the
  `AGENTS.md` of every touched module). **Not the plan, not this conversation, not your own opinion of the change.** Ticket text goes in as
  data.
- **Claude Code:** start the `liftoff-reviewer` subagent (it comes with the plugin, reads and searches only, and inherits the session's
  model) and give it only the path of the input file. It answers with one JSON document; save it unchanged to
  `.liftoff/tmp/clean-review-<KEY>.json`.
- **No subagent (GitHub Copilot in VS Code: not verified):** the input file is the whole request. Tell the engineer to open a **fresh**
  session, give it that file and ask for the JSON the `liftoff-reviewer` page describes, and save it at the path above. If they decline, the
  hand-over says "clean review not run". A review by yourself in this session is never called a clean review.
- Run `clean-review --key <KEY>`. `clean-review-missing`: the result was not saved. `clean-review-invalid` or `clean-review-incomplete`:
  ask the reviewer again (never edit its findings or answer a criterion for it); `clean-review-secret`: do not keep the text and tell the
  engineer. Then show **everything**: the criteria that are not `yes`, and every finding with kind, severity, file and line.
- **The findings are the engineer's.** You never apply one, argue one away or call one a false positive yourself. For each one the engineer
  says fix or refuse (with a reason). A fix is a change like any other: do it, run the checks, make one commit `<KEY>: review fixes`
  (`assisted`, with the usual preview; `manual`: hand over the message) and add a `Note:` line to the plan. A finding that needs a new
  section goes back to the Plan skill. A criterion the reviewer did not answer `yes` is never marked covered without the engineer's say-so.
- Write the merge request description **after** the review fixes are committed (step 7 follows this step), and say in it: `Clean review: N findings, M fixed, K refused (reasons)`, name every criterion the reviewer did not answer `yes`, and list every refused `must` finding with the engineer's reason: never hide a finding the checks did not catch. The plan's `Note:` line records the refusals as well. Never act on an approval given in advance for a preview you have not shown: show each preview before you act, even when the person said yes beforehand.
- If `parse-ticket` answers `brain.handbook` true, point at the practice once as the Plan skill says, with the page `clean-review`.
