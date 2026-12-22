---
'@microeinhundert/harness-kit': patch
---

`main-checkout-commands` also judges a line through the shells it may leave, and refuses what it finds beside what it refused before.

- **Parts that may not run** (after `&&` or `||`, a branch, a loop's body) are judged with and without: `D=/main; [ -n "$X" ] && D=/worktree; git -C "$D" commit` is refused.
- **Declarations** set the variables they assign, a `~` expanded: `export D=~/main; cd "$D" && git commit` is refused.
- **Child shells** get the line's variables, their command's own (`D=/main sh -c '…'`, `env D=/main sh -c '…'`) and the text their parent expands.
- **With `unknown: "refuse"`**, a value the line may have changed out of sight (`read D`, `source env.sh`, a `for` over the name) and a function that moves, exported to a child shell or removed on a branch that may not run, are refused as unknown.
- **A line past the bound of its reading** is refused, whatever `unknown` says, where the Policy failed open before, let it through or kept the other Policies from answering: one that costs too much to read (a variable that doubles twenty times and is run, a script nested in scripts), takes longer than three seconds, or nests too deeply to parse (hundreds of groups, more than a hundred command substitutions). The refusal says which.
- **Thousands of words after a heredoc's opener** and **a blank that is not ASCII** (`ls` and a no-break space) no longer keep a line from being read; such a blank is a part of its word, as in bash.
- **A folder that cannot be looked up** (no permission, a name of 300 characters) no longer keeps the rest of the line from being judged; `failMode` answers only where nothing else is refused.
- **A `~` that `env -C` or `sudo -D` enters** is the home folder: `env -C ~/main git commit` is refused, and `env -C ~ git -C ../../.. log`, refused before by mistake, is allowed.
- **An error of the parser in one reading of a line** no longer keeps the other from being judged.

It is no complete account of what a shell may do: the Policy's page lists what it lets through.
