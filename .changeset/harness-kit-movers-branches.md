---
'@microeinhundert/harness-kit': patch
---

A function that moves the shell stays one when a part of the line that may not run removes or redefines it (after `&&` or `||`, in a branch of an `if` or a `case`, in a loop's body), so a later call of it loses the folder: `go() { cd /main; }; true || go() { :; }; go; git commit -am x` is no longer judged in the worktree it does not run in.
