---
'@microeinhundert/harness-kit': minor
---

Add the built-in Policy `shell-edits`: after a Bash call it tells the agent which tracked files the call changed through a script, a stream editor (`editors`, interpreters, `sed`, `perl` and `tee` by default) or a redirection, with the step to edit them with the Edit and Write tools instead. Untracked and ignored files, and what a formatter, git or a package manager writes on a line without an editor, are never named.
