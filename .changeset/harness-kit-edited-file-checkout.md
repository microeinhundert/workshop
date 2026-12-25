---
'@microeinhundert/harness-kit': patch
---

`format-on-edit` now formats a file edited in a linked worktree by the worktree's own formatter and configuration. In a session that started in the main checkout, the main checkout's formatter ran on it before, and a file of a worktree outside the main checkout was not formatted at all. A worktree whose formatter is not installed leaves the note that says so.
