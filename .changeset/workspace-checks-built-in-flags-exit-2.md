---
'@microeinhundert/workspace-checks': patch
---

`--help`, `--version` and `--completions` now exit with `2` and say on standard error that the run ended with no verdict: they print their answer without checking anything, so a gate that runs `workspace-checks check --help` by mistake no longer reads it as a pass.
