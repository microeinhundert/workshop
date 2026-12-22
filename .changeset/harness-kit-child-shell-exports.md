---
'@microeinhundert/harness-kit': patch
---

A child shell (`sh -c`, a script piped or fed to a shell) now starts as bash starts one: with the functions the line exported (`export -f`, `declare -fx`, or everything after `set -a`) and only the variables it exported, took from the starting environment or set as the command's `NAME=value` prefixes. `export`, `declare`, `typeset` and `readonly` now set the variables they assign. So `export D=/main; sh -c 'git -C "$D" commit'` and `D=/wt; D=/main sh -c 'git -C "$D" commit'` are placed in the main checkout, where they run, and `D=/main; sh -c 'git -C "$D" log'`, whose child sees no `D`, is no longer placed there.
