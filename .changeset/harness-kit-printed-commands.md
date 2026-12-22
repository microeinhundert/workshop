---
'@microeinhundert/harness-kit': patch
---

A command the kit prints for the agent to run holds a branch, a remote, a plugin or a path as one word of the shell, and does what it says for that name alone. Git accepts a branch named `feature/$(…)`, and the `git push` of `work-saved` and `pull-request` printed it as it is, so an agent that ran the line ran what the name holds, which another person may have chosen. Such a name is in single quotes now.

- A printed push or merge that names a branch names it in full, `refs/heads/<branch>:refs/heads/<branch>`, since git reads a branch named `@`, `tag`, `heads/main` or `--mirror` as something else. `git push` and `git push -u origin HEAD` print as before.
- A name with a character that cannot be printed (a control character, a line separator, a change of direction) gets no command: the message says what to do without it.
- A `createHint` is not filled with a name that holds shell syntax, starts with `-` or `+`, or is `@`.
- A configuration whose `remote` for `work-saved` or `pull-request` is empty, starts with a dash or holds such a character is refused, naming the option: git reads `--mirror` in its place as an option.
- Branch names in the messages of `work-saved` and `pull-request` stand in backticks.
- In every message but those of `main-checkout-paths` and `main-checkout-commands`, such a character of a branch, a path or a text of the forge or the tracker stands as `�`, so a name with a line feed in it adds no line that reads as the kit's own.
