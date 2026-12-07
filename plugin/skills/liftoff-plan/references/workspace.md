# Plan in a workspace of several repositories (step 5)

Read this only when `parse-ticket` answered `workspace`. The skill's Rules apply as they are.

The first line under every
section heading is `Repository: <name>`: a folder of `workspace.repositories` (a module's is `workspace.modules[].repository`),
or `.` for files of the config root itself, valid only when `workspace.rootRepository` is true. A section changes one
repository: a step that spans two is two sections. A section that changes nothing in the project (reading, tracing,
checking, notes under `.liftoff/`) says `Repository: none`; never for a section that edits a file of a repository, even
temporarily. When `plan --key` refuses with a `section` and `candidates`, say which
section and why, propose one candidate, ask, and write the line only after their yes; never guess. Files outside every
repository with `rootRepository` false need a configuration repository: say so, and that LiftOff's setup page offers one
(the Init skill, "open LiftOff"). The line is part of the approved text, so an approved plan changed this way is approved
again. Tell the engineer every `repository-left-out` and `repository-mismatch` warning.

When the plan changes more than one repository (`workspace.changed` of `plan --key`), ask once whether one merge request
has to be merged before another. If so, write one sentence starting `Merge order:` above the first section (for example
`Merge order: api, then web.`). It is part of the approved text; Build copies it into the descriptions. If not, write
nothing.
