---
'@microeinhundert/harness-kit': patch
---

The bin keeps Node's compile cache in `node_modules/.cache/harness-kit/compile-cache` of the installed package instead of in `dist/.compile-cache`, so a run no longer writes into the build's output folder. An install the bin cannot write still runs without the cache.
