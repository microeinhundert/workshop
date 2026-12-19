---
'@microeinhundert/harness-kit': patch
---

The `harness-kit` stand-in says why its bundle could not be loaded and exits with 2, instead of Node's unhandled rejection, where `dist/cli.mjs` is cut off. In a checkout that holds the kit's `src/`, it runs the bin from there where `dist/` is missing or cannot be loaded.
