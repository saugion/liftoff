# The ticket-po-review practice when it is not `on`

Read this only when `connect-info` answered `practices["ticket-po-review"]` as `nudge` or `off`. The skill's Rules apply as they are.

- **`nudge`**: ask the same questions, but write the assumptions numbered into the preview and let one yes approve them. Write **no review file**:
  without `--review`, `draft-tickets` answers `ready` with the warning `review-skipped`, which is what you expect here. If the person answers some
  assumptions (changes one, drops one), apply the answers to the description and still write no file. A review file, if one exists, must be
  complete: an assumption in it with no answer makes the batch not `ready` (`assumption-unanswered`).
- **`off`**: do not ask the why and the out-of-scope questions, do not list assumptions, write no review file; the batch is
  shown and approved once, as before. Still never invent facts, and still leave what you do not know as `_TBD_`.
