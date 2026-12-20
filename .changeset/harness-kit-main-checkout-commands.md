---
'@microeinhundert/harness-kit': minor
---

A new built-in Policy, `main-checkout-commands`, refuses a Bash command that an agent working in a linked git worktree would run in the repository's main checkout (after a `cd`, `pushd` or `popd`, or with `git -C`), or a line that ends with a `cd` into the main checkout, where the agent's next call would start.

The refusal names the command, the main checkout and the same command aimed at the matching folder of the worktree, quoted so that it runs as written; `decision: "ask"` lets the user confirm instead. A move behind `eval` or `command`, and a `builtin cd`, is followed.

With `unknown: "refuse"`, a command whose folder the Policy cannot follow (`cd "$DIR"`, `cd "$(…)"`, `cd -`, `git -C "$X"`, after `source` or a function that moves), a line that ends in such a folder and a line the parser reads only in part (a script it runs with `sh -c` or `eval` included) are answered the same way, with a fix that names a form it can follow (the folder as an absolute path, or the script in a file run by path), so the agent rewrites the command and retries; by default they are allowed.

A call from a main checkout, a folder inside another worktree, a command on a remote host and a worktree of a bare repository are allowed.
