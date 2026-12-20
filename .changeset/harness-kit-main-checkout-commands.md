---
'@microeinhundert/harness-kit': minor
---

A new built-in Policy, `main-checkout-commands`, refuses a Bash command that an agent working in a linked git worktree would run in the repository's main checkout (after a `cd`, `pushd` or `popd`, or with `git -C`), or a line that ends with a `cd` into the main checkout, where the agent's next call would start. The refusal names the command, the main checkout and the same command aimed at the matching folder of the worktree, quoted so that it runs as written; `decision: "ask"` lets the user confirm instead. A call from a main checkout, a folder inside another worktree, a folder the parser cannot follow and a worktree of a bare repository are allowed.
