---
'@microeinhundert/harness-kit': patch
---

`main-checkout-commands` also judges a line through the shells it may leave, and refuses what it finds beside what it refused before.

- **Parts that may not run** (after `&&` or `||`, a branch, a loop's body) are judged with and without: `D=/main; [ -n "$X" ] && D=/worktree; git -C "$D" commit` is refused.
- **Declarations** set the variables they assign, a `~` expanded: `export D=~/main; cd "$D" && git commit` is refused.
- **Child shells** get the line's variables, their command's own (`D=/main sh -c '…'`, `env D=/main sh -c '…'`) and the text their parent expands.
- **With `unknown: "refuse"`**, a value the line may have changed out of sight (`read D`, `source env.sh`, a `for` over the name) and a function that moves, exported to a child shell or removed on a branch that may not run, are refused as unknown.
- **A line that costs too much to read** (a variable that doubles twenty times and is run, a script nested in scripts, a command behind thousands of wrappers) is refused within seconds, whatever `unknown` says, where the Policy failed open before or kept the other Policies from answering.
- **A folder no file system holds** (`git -C /<300 characters> log`) no longer keeps the rest of the line from being judged, and `env -C ~/main git commit` is placed in the home folder's `main`.

It is no complete account of what a shell may do: the Policy's page lists what it lets through.
