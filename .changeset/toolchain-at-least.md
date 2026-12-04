---
"@microeinhundert/harness-kit": minor
---

A `toolchain` pin can use `match: 'atLeast'`, which refuses an older version or another major and only notes a newer minor or patch of the same major, comparing versions as semver. Its `versionCommand` can also be a list of commands, tried in order until one exits 0 with a version the pin can read; a command that exits with a failure no longer counts as printing a version.
