---
'@microeinhundert/harness-kit': patch
---

`main-checkout-commands` also judges a line through the shells it may leave, and refuses what it finds beside what it refused before.

- **Parts that may not run** (after `&&` or `||`, a branch, a loop's body) are judged with and without: `D=/main; [ -n "$X" ] && D=/worktree; git -C "$D" commit` is refused.
- **Declarations** set the variables they assign, a `~` expanded: `export D=~/main; cd "$D" && git commit` is refused.
- **Child shells** get the line's variables, their command's own (`D=/main sh -c '…'`, `env D=/main sh -c '…'`) and the text their parent expands.
- **With `unknown: "refuse"`**, a value the line may have changed out of sight (`read D`, `source env.sh`, a `for` over the name) and a function that moves, exported to a child shell or removed on a branch that may not run, are refused as unknown.
- **A line too large to follow** (a command behind thousands of wrappers, a variable that doubles until no string holds it) is refused, where the Policy failed open before. A line nested too deeply to read still counts as read in part, which only `unknown: "refuse"` refuses.

It is no complete account of what a shell may do: `time cd /main`, the script of a `trap` or of `find -exec`, and a variable a function of the line sets are among what it still lets through. The Policy's page lists them.
