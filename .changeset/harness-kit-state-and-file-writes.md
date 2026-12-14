---
'@microeinhundert/harness-kit': minor
---

Harden the state and files the kit writes.

- `harness-kit explain` is a dry run of the built-in Policies: it marks no worktree as checked, and `codegraph` and `rules` start nothing and write no file.
- `settings sync` writes `.claude/settings.json` atomically and refuses to write over a file that changed while it synced.
- `rules` writes its manifest atomically and before its files, so two entries that fill one fresh target at once keep each other's files, and a manifest that cannot be read no longer empties the target.
- `format-on-edit` keeps the mark of a Bash call by its `tool_use_id`, so Bash calls that overlap each format what they wrote. `HookInput` has the optional `toolUseId`.
- Session state older than 14 days is removed at a session start, and finished gate runs older than 14 days at a `gate run`.
- `SessionState` has `once`, `claim`, `isClaimed`, `keyed` and `sweep`; a hand-written `SessionState` adds them.
- A commit with `--git-dir` and `--work-tree` (or `GIT_WORK_TREE`) records its Touch for the work tree it names.
