---
'@microeinhundert/harness-kit': minor
---

Harden the state and files the kit writes.

- `harness-kit explain` is a dry run of the built-in Policies: none writes a file, it marks no worktree as checked, `codegraph` starts no sync or build, and `rules` copies no file, asks git nothing about its target and adds nothing to `.git/info/exclude`. A built-in still starts what it reads its Decision from: git reads, `df`, an `external` Policy's executable and a `stop-command`'s command.
- `settings sync` writes `.claude/settings.json` atomically, through a settings file that is a symbolic link, and refuses to write over a file that changed while it synced.
- `rules` writes its manifest atomically and before its files, so two entries that fill one fresh target at once keep each other's files, a sync that is interrupted leaves no file behind that the next one does not remove, and a manifest that cannot be read no longer empties the target.
- Atomic writes go through one temporary file beside the written one, `.atomic-write-tmp-<name>.<random>`; one a killed write left behind is removed by a later write into the folder.
- `format-on-edit` keeps the mark of a Bash call by its `tool_use_id`, so Bash calls that overlap each format what they wrote; a call that is refused leaves no mark, and the mark of a call that never ended is dropped after an hour. A `tool_use_id` that is not a text reads as none.
- Session state older than 14 days is removed at a session start, and finished gate runs older than 14 days at a `gate run`, each under a two-second limit; a session that writes its state again while the sweep runs keeps it.
- A commit with `--git-dir` and `--work-tree` (or `GIT_WORK_TREE`) records its Touch for the work tree it names.

No configuration changes. Code that builds these two values by hand stops compiling until it follows them:

- `SessionState` has `once`, `claim`, `isClaimed`, `keyed` and `sweep`; a hand-written `SessionState` adds them (`inMemorySessionState` has them).
- The `HookInput` of a `PreToolUse` and a `PostToolUse` has `toolUseId`; a payload built by hand adds `toolUseId: Option.none()` (`preToolUse`, `postToolUseEdit` and `hookInputOf` set it).
