---
'@microeinhundert/docs': patch
---

A docs app's build records the hash of the page and example files it was built from (`dist/sources.sha256`), and the built-site suites compare that record with the files by content instead of by modification time, so a build the Turborepo cache restores beside a fresh checkout is no longer read as stale.
