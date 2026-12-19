---
'@microeinhundert/harness-kit': minor
---

A new built-in Policy, `main-checkout-commands`, refuses a Bash command that an agent working in a linked git worktree would run in the repository's main checkout (after a `cd`, `pushd` or `popd`, or with `git -C`). The refusal names the command, the main checkout and the same command aimed at the worktree; `decision: "ask"` lets the user confirm instead. A call from a main checkout, a folder inside another worktree and a folder the parser cannot follow are allowed.
