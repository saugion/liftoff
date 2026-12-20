# Build in a workspace of several repositories

Read this when `plan --key <KEY>` answers `workspace`. Steps 2 and 3 of the skill, its Rules, its Git mode and its
Corrections apply as they are. The steps below take the place of the clean tree check of step 1 and of steps 4 to 9.
Run steps 2 and 3 first, then start here.

## Folders and files come from the CLI

`parse-ticket` returns `build.repositories`: one entry for each folder a plan could change, with `name` (the folder, or
`.` for the configuration repository), `path`, `mrTemplate`, `mrDescriptionFile` and `mrCreate`. The branch, title,
target branch, labels and reviewers in `build` are the same for all of them; ignore the top-level `build.mrCreate`,
`build.mrDescriptionFile` and `build.mrTemplate`.

The repositories you work in are the entries named in `workspace.changed`. Every git command is
`git -C "<path>" ...` with the `path` of an entry. Never join a folder name to the root yourself.
**Never write in a repository the plan does not name**: no file, no branch, no commit; the one exception is the brain ingest of W6b in `.`, after its own yes.

**When `workspace.changed` is empty** (every section says `Repository: none`) there is no git step: do the sections,
check them, and in the hand-over say there is no branch and no merge request.

## Where Build may start

From `<config root>`: any plan. From inside a repository, run `pwd -P` and compare: go on only when `workspace.changed`
is empty, or holds exactly one name and its entry's `path` is that folder. Otherwise stop: create no branch and change
no project file (the saved ticket under `.liftoff/` is fine). Name the repositories the plan changes and say to start
the agent in `<config root>` and run Build there.

## W1. Check every repository

If a branch named `build.branch` already exists in a changed repository, or a section that names a repository has a
ticked box, this is a resume: read "Resuming" below first. In `manual` mode a branch the engineer has just made for
you, with no commit and no ticked box, is not a resume. On a resume, uncommitted changes are not a failure of the
checks below: "Resuming" says what to ask.

For **each** changed repository, with read-only commands, before any write:

1. `git -C "<path>" rev-parse --show-toplevel` is `path` itself.
2. `git -C "<path>" rev-parse --verify -q HEAD` succeeds. A repository with no commit stops Build.
3. `git -C "<path>" status --porcelain` is empty. In the configuration repository (`.`) the entries that are the folders
   of `workspace.repositories` are not counted.
4. The target branch (`build.targetBranch`, the same for all) exists: `refs/remotes/origin/<target>` when
   `git -C "<path>" remote` lists `origin`, else `refs/heads/<target>`. That ref is the repository's **base** below.
   A repository with no `origin` does not stop Build: it cannot be pushed, so say so now and in the hand-over. With no
   `build.targetBranch`, ask which base each repository uses.
5. The current branch (`git -C "<path>" branch --show-current`).

Report every failure of every repository all at once, each with what the engineer can do (commit or set aside their own
changes, create or fetch the target branch), and create nothing. Never fetch, switch or clean up on your own.

## W2. Branches

One preview, repository by repository: its `path`, the branch `build.branch`, what it starts from (the current branch;
when that is not the target branch, ask which one), and the command `git -C "<path>" switch -c "<branch>"`. Say that
each plan section will be one commit in its repository, and which repositories cannot be pushed. **Apply on one yes**,
which covers what is listed and those commits; the engineer may leave one out, and then you build none of its sections
and say so. If a command fails, stop, show the error, say which branches exist now, and ask. In `manual` mode give the
commands and wait until the engineer says they are on the branch everywhere: change no project file until then, even if
asked to go on (hand over instead, with the commands). Remind them that moving the ticket to its
working lane is theirs to do.

## W3. Sections

**Before the first section** (on a resume: the first section you do in this session), note for every entry of `build.repositories` its
`git -C "<path>" rev-parse HEAD` and `git -C "<path>" status --porcelain`.

Then do the sections in plan order, as step 5 of the skill says (checks, ticks, `plan --key <KEY>` before each section
and each commit, `Note:` lines, `verify-first`), with these differences:

- The section's repository is `sections[].repository` in the answer of `plan`. A `Repository: none` section changes
  nothing in the project: do it, tick it, make no commit.
- Before your first section in a repository, read its `AGENTS.md` (and those of the modules the section touches) there.
- Run the checks the plan and those files name in that folder.
- **after each section**, before its commit, compare every repository with what you noted (leave out the folder entries
  of step W1.3). A new change in any other repository: stop, show it, and ask. If the plan does not name that
  repository, go back to the Plan skill. Never commit it and never delete it. Then note the new state.
- **Configuration repository (`.`) only:** its `.gitignore` may ignore everything it does not list, and an ignored new
  file does not show in `status`. Before the commit, for every file the section created or edited run
  `git -C "<path>" check-ignore -q -- "<file>"`: exit 0 means ignored, 1 means it is let in (do not use `-v` to decide:
  it also exits 0 for a file that a `!` line lets in; use it only to show the rule). For an ignored file, stop: do not
  tick the section or go on until the engineer answers. Show the lines to add at the end of that `.gitignore`. Run the
  same check on each folder on the way, top first, written without a trailing slash, and add `!/<folder>/` and
  `/<folder>/*` only for the folders that this answers ignored (adding them for a folder already let in would shut out
  its other files); then `!/<folder>/<file>`. Add them only after a yes, run the check again, put `.gitignore` in the
  same commit and write a `Note:` line. Never force a file in.
- The commit's subject is `<KEY>: section <n>, <title>` (keep `section <n>` if a hook asks for another form: a resume
  reads it). Stage only the section's files, one by one: `git -C "<path>" add -- <files>`, then
  `git -C "<path>" commit -m "<subject>"`. In `manual` mode give the engineer those commands and the file list.

## W4. Self-check

Run each changed repository's checks once more. Read every diff (`git -C "<path>" diff <base>...HEAD`) and compare
them **together** with the acceptance criteria and the plan, as step 6 of the skill says. Where the commits are the
engineer's and not made yet (`manual`), read the working tree instead: `status` and `diff`, new files included.

## Files of the root, from inside a repository

When you started inside a repository, `<config root>/CONSTRAINTS.md` and a template in the root are outside what this
folder grants: read them with your file tools, so the session can ask the engineer. If a read is refused, name the file
and never get it another way (no shell command, no search, no copy). A refusal ends your turn: when the engineer says to
go on, go on without the file and say so in the hand-over. Never read `<config root>/AGENTS.md` yourself: its content
reaches you only through the loaded instructions (step 1).

## W5. The clean review (only when step 6b of the skill applies)

**One reviewer for each changed repository**, as step 6b says, with these names under `.liftoff/tmp/`:
`clean-review-<KEY>.<name>` followed by `.diff`, `.md` or `.json`; for the configuration repository (`.`) the name is
left out: `clean-review-<KEY>` followed by the same endings.

- The diff is that repository's `git -C "<path>" diff <base>...HEAD`.
- In `manual` mode the review runs after the engineer committed. With no commit to read, say "clean review not run" in
  the hand-over and the descriptions, and that it comes before the push.
- On a resume, a saved review still stands when that repository's diff has not changed since.
- The input file holds the repository's `path` and what step 6b lists, by absolute path: the root's `CONSTRAINTS.md` and `AGENTS.md` (give the
  path, even when you may not read the file), the repository's `AGENTS.md` and those of its touched modules. When more
  than one repository changes, add: "This ticket changes several repositories and this diff is only one of them:
  answer `unclear`, not `no`, for a criterion this diff does not show." Say that file paths in findings are relative to
  the repository.
- Save each answer unchanged, then run `clean-review --key <KEY>` **once**. It reads all of them and answers
  `repositories` (one report each), `errors` (each with its `repository`) and `unmet` (met means at least one `yes` and
  no `no`). While `ok` is false, treat **every criterion as unsettled**, whatever `unmet` holds, and ask that
  repository's reviewer again.
- A reviewer that lists files in `unread` ran without them: say so, with the file names, in the hand-over and in that
  repository's description ("clean review run without ...").
- The findings are the engineer's, per repository. A fix is one commit `<KEY>: review fixes` in the repository it
  changes; then write that repository's diff again and run its review again.

## W6. Descriptions

One for each changed repository, written to `<config root>/` joined with its `mrDescriptionFile`. Fill its
`mrTemplate` when it has one, read at exactly that path (it may be the root's); `mr-template-missing` names the
repositories without: write a short summary. Say nothing in a description about a repository that cannot be pushed:
it would go stale. Include the
ticket URL, what **this** repository changes, the self-check result for it, the clean review line, and
**the other repositories** changed for the ticket, on the **same branch** (say their merge requests are not open yet:
the engineer links them). With one changed repository there are none to name. When the plan's text has a
`Merge order:` sentence, copy it into every description.

## W6b. The project brain (only when `parse-ticket` answers a `brain` that is not null **and** `brain.afterBuild` is `propose`; otherwise skip it)

The brain lives in `<config root>` (the repository `.`), not in the repositories the plan changed. After W6, offer in
one line to add what this work taught the team to the wiki, and say that the change goes in the configuration
repository. The engineer may decline: a decline changes nothing, and the hand-over says the Brain skill, run from
`<config root>`, can ingest later. A repository that was left out of the build (W2) does not stop the ingest.

On a yes, follow `references/brain-ingest.md` and the Brain skill's `references/ingest.md`, with these differences:

- Every CLI call and file path is relative to `<config root>`; every git command is `git -C "<path of .>" ...`.
- The sources are one batch: the ticket, the plan and **one merge request description for each changed repository**
  (kind `mr`, the files of W6), with one preview.
- **The branch.** When `.` is in `workspace.changed`, the brain commit goes on its ticket branch (`build.branch`) and is
  reviewed in that repository's merge request. Otherwise `.` has no branch of this build: ingest.md 3e applies as it does
  outside Build (never on the target branch; on it, the preview starts with `git switch -c brain/<the ticket key,
  lowercase>`), and the brain gets its own merge request in the configuration repository.
- **Before the first write**, `git -C "<path of .>" status --porcelain` must show nothing but the workspace's folder
  entries (see W1.3) and what this build changed there. Anything else: show it and ask; never stage it.
- The brain's files may be ignored by the configuration repository's `.gitignore`: run the `check-ignore -q` test of W3
  on the files before the commit and stop on an ignored one.
- The commit is `<KEY>: brain ingest`, in `assisted` mode after its own yes; in `manual` mode hand over the commands.
  Never push from here: the push is W7.

**Skip the handbook** question of `brain-ingest.md` here: its page edits go on their own branch from the target branch,
which this build did not create.

## W7. Push (`assisted` only)

When W6b made a commit on a branch of `.` that is not one of the changed repositories (`brain/<key>`), it joins this
preview as one more repository: `git -C "<path of .>" push -u origin "<branch>"`, last in the order.

Read the ticket again and compare the criteria, as step 3 says, once, before the first push. For each changed repository
list `git -C "<path>" log --oneline <base>..<branch>` and point out any commit that is not this ticket's. A repository
whose branch is already on the remote at the same commit is done: do not push it again.

One preview with every command, `git -C "<path>" push -u origin "<branch>"`, in the order the repositories first appear
in the plan, or in the `Merge order:` order when there is one. **Apply on one yes**; the engineer may leave one out.
Run them one at a time and **stop at the first failure**: show the error verbatim, then say for each repository whether
it is pushed, and ask once; on a no, go to W8. Retrying, or pushing the remaining ones, needs a new yes. Never force a
push or try another remote or branch name. In `manual` mode skip this step, and read the ticket again before the hand-over instead.

## W8. Hand over

What step 9 of the skill asks, with **one block for each repository**, in the push order: its name and `path`, the
branch, its commits, pushed or not (when not, the push command; when it has no `origin`, no push command: say a remote
must be added first), its
`mrCreate` exactly as returned (marked "after the push" when it is not pushed), the title, labels and reviewers, and
its description file. With `mrCreate` null there is no merge request command. When W6b made a `brain/<key>` branch in `.`, add a block for it: the branch, the brain commit, pushed or not, and that
its merge request is opened by the engineer (there is no description file or `mrCreate` for it). Add the merge order, the clean review,
what was not done, and the ticket's lane. Never run `mrCreate` yourself.

## Resuming

Read the state from git, repository by repository; there is no other record:

- `git -C "<path>" rev-parse --verify -q "refs/heads/<branch>"` and `branch --show-current`;
- `git -C "<path>" log --format=%s <base>..<branch>`: match each commit to its section by `section <n>`;
- `git -C "<path>" status --porcelain`;
- `git -C "<path>" ls-remote --heads origin <branch>` against `rev-parse <branch>`.

`<base>` is the one of W1.4. Show a table: repository, branch, sections committed, changes, pushed. When commits and
ticks agree, go on at the first section not done. A `Repository: none` section, and one that only ran checks, has no
commit: that is expected. Switching to the branch, or creating it where no section is done yet, is shown in the preview
of W2 and needs its yes.

Show and ask, one repository per message, so that a yes cannot answer two things, for each of these:

- a **ticked section with no commit**: with changes in that repository, show them and offer to commit after a yes;
  with a clean tree, ask what happened;
- a **commit with no tick**: run the section's check, tick it if it passes, else ask;
- changes that belong to **no current section**: ask whose they are;
- a **branch that is gone** where sections are done (merged and deleted, for example);
- a remote branch that differs from the local one.

Never recreate, reset or redo on your own.
