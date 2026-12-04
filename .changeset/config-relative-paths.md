---
'@microeinhundert/harness-kit': minor
---

Breaking for `command-policy` list files: a path that starts with `./` or `../` now resolves against the folder of the configuration file that declares it (a central configuration's own folder, not the local one's) instead of the Policy's root; write the path without `./` to keep the old meaning. The same rule applies to the new `{ file }` form of `allowed-paths`' `allowOnly` (a file of globs) and to `toolchain`'s `expectFromFile`, which also takes a `pattern` whose first group is the version. `override.allowFile` expands `$CLAUDE_CONFIG_DIR` (`~/.claude` without the variable) and still refuses a file inside the project.
