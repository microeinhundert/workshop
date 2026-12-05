---
'@microeinhundert/harness-kit': patch
---

The interpreter guards no longer fail open or ask without reason. Ruby's and Lua's `-v` runs the script that follows it, so `ruby -ve '…'`, `ruby -v -` and `lua -v -` are read as code like any run, and an option that only prints information (`python3 -V`, `node --test`) no longer stops the kit from reading the input when the arguments name it as the script (`-`, `/dev/stdin`, `-- -`). An interpreter reading its code from its input passes again when its own arguments hold a variable or a pattern (`python3 - "$x" <<'EOF'`), and so does one that follows a `for` loop whose items a substitution builds (`for f in $(ls *.json); do …; done`). `protected-paths` reads the code of a 4 MiB bundle in tens of milliseconds instead of seconds (a table of states over reused buffers, a prefilter on every literal text of the glob), in steps that let the Policy's timeout interrupt the reading, so a slow reading fails closed instead of blocking the hook.
