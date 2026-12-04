---
'@microeinhundert/harness-kit': minor
---

`format-on-edit` gains `shellWrites: true`, which also formats the files a `Bash` call writes (a generator, a script, a heredoc) that a formatter takes, skipping git-ignored files and any merge, rebase or cherry-pick in progress; `shellWritesLimit` (50) caps the files, and past it a note names the count and none is formatted.
