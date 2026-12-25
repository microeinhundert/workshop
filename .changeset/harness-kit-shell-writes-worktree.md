---
'@microeinhundert/harness-kit': patch
---

`shell-edits`, and `format-on-edit` with `shellWrites`, now read the checkout a `Bash` call ran in. An agent working in a linked worktree was told that its read-only command had changed files that another session was editing in the main checkout, those files were formatted for it, and its own writes in the worktree went unseen.
