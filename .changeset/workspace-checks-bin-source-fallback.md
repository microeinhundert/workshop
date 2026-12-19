---
'@microeinhundert/workspace-checks': patch
---

In a checkout that holds workspace-checks' `src/`, the `workspace-checks` stand-in runs the bin from there where `dist/` is missing or cannot be loaded, instead of stopping with the build to run.
