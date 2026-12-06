---
'@microeinhundert/harness-kit': patch
---

A keep-awake command and a background CodeGraph index build outlive the hook on macOS too. Where `setsid` is not installed, as on macOS, they stayed in the hook's process group, so whatever stopped that group once the hook ended stopped them with it; they now start in a process group of their own there (the job control of `set -m`).
