---
'@microeinhundert/harness-kit': patch
---

`format-on-edit` with `shellWrites` takes no mark of a working copy whose changed files make a mark larger than the 64 KiB a state entry is read to. Before, such a mark was read cut off, never decoded and was never dropped as unused, so it stayed in the session's state for good and the call's writes went unformatted. A defect while a debug log is written, or while a pattern is appended to `.git/info/exclude`, is now logged as a warning (`debug_log_write_died`, `exclude_file_append_died`) before it is dropped, instead of vanishing unseen; the answer of the call does not change. A command of git that did not finish says so in the wording shared with the other kits: "had not finished after <time>", or "was stopped by <signal> before it finished". The supported platforms and Node version are read from one exported table that a test holds equal to the manifest's `os` and `engines.node`.
