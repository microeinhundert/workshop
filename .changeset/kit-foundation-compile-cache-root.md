---
'@microeinhundert/release-kit': patch
'@microeinhundert/harness-kit': patch
'@microeinhundert/workspace-checks': patch
---

A run from the source (`MICROEINHUNDERT_SOURCE=true`) keeps Node's compile cache in the package's `node_modules/.cache/<tool>/compile-cache`, no longer in a `src/node_modules` folder.
