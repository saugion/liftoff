# Build off the straight path (step 5)

Read this only when step 5 of the skill says so. The skill's Rules and Git mode apply as they are, and so does its rule that `plan --key <KEY>` runs before each section and before each commit and that a `stale` plan stops the build.

## The repo's own check is broken, or a section only runs checks

If the repo's own check command is broken in this environment (it fails with or without your change), do not edit it unless the plan says to: run the closest equivalent, say exactly what you ran and why, leave the section unticked (blocked) and hand the problem to the engineer (if they then accept the equivalent command, tick the section once it passes and write a `Note:` line saying which command stood in; a "see it fail" step that cannot be trusted because the check itself is broken is ticked only when the failure was the expected one); a section that only runs checks makes no commit, and you never make an empty one.

## Two sections that cannot be split cleanly (`manual` mode)

If two sections touch the same files and cannot be split cleanly, say so and offer one combined commit or `git add -p`.

## A step contradicts a criterion, a deviation, a plan whose text changed

Changing the plan's content (not a checkbox) makes it
`stale`: if a step contradicts an acceptance criterion, stop before that step and ask the engineer (following the plan or the ticket is their call; either answer is a `Note:` line, or a new approval through the Plan skill if a section changes). A deviation that is small is told to the engineer and noted in the plan file as a line that starts with `Note:` (it does not count as content, so the approval stays valid), outside the
checkbox lines (a `Note:` records a deviation only, never a preference or a chat); a deviation that needs a new or different section goes back to the Plan skill for a new approval.

Ticking checkboxes and `Note:` lines never make a plan stale, only changed text does (a hand edit, usually); the CLI gives no diff, so
tell the engineer the plan text changed since the approval, ask what they changed, and send them to the Plan skill to
approve it again.

## A plan that starts with failing tests, or a check that can only pass later

**A plan that starts with failing tests** wins over a repo rule like "run the checks before every commit" for that
first, intentionally red commit: make it, and say so in the push dry-run so the engineer can squash it.
The same holds when a repo check can only pass after a later section (it needs a file that section creates): the
earlier section's own check from the plan is what counts. Commit it (`manual`: hand it over) and say so in the push
dry-run or the hand-over, so nobody is surprised by a red repo check on that commit.
