# verify-first (Build)

Read this only when `parse-ticket` answers `practices["verify-first"]` as `on` or `nudge`. The skill's Rules and Git mode apply as they are.

A section with `verify AC<n>:` items
starts with its checks: write or name the check, run it and **see it fail for the right reason** (a check that passes before the code exists
checks nothing: rewrite it), then implement, then run it again until it passes, showing the real output of both runs. For a bug the first
item is the failing reproduction. Never weaken a check to make it pass (no deleted assertion, no skipped test, no looser threshold): if the
check is wrong, say why and ask. The red-to-green is yours to show, not a `Note:` line (those are for deviations only). A `verify AC<n>: manual:` item is the engineer's to tick: leave it unticked, say in the hand-over that it is still theirs, and do not let it hold back the section's commit; a section that only runs checks is done when they pass. If the check the plan names passes after any change at all (the repo has nothing better), say so to the engineer before you rely on it: it proves little, and the self-check must not call the criterion covered because of it.
