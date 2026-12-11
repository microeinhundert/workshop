---
'@microeinhundert/harness-kit': major
---

harness-kit no longer reads Bash commands, so it never refuses or asks about one; which commands run is left to Claude Code's own permissions.

- Removed the built-in Policies `command-policy` (with its presets), `protected-paths`, `hook-bypass`, `status-sync`, `tracker-fields` and the git, agent and forge guards (`branch-name`, `branch-switch`, `commit-subject`, `forge-guard`, `merge-method`, `push-target`, `readonly-agents`, `stage-scope`, `stash-safety`), the `GIT_CONVENTIONS` export, the protocol operation `classify_command` with `CommandKind` and `CommandKindSchema`, and the `body` section of `pull-request`. Remove their entries from your configuration, then run `harness-kit settings sync`.
- `self-protection`, `generated-paths`, `allowed-paths` and `new-file` judge only the editing tools (`Edit`, `MultiEdit`, `NotebookEdit`, `Write`).
- A session's Touches come from edits only; a commit through Bash no longer records one, and `pull-request` checks the branches the session edited on.
- A configuration that does not load no longer blocks tool calls: its error and fix appear at the session start and with each prompt.
- A missing bin or runtime no longer blocks tool calls: every hook prints a note naming the install and goes on.
