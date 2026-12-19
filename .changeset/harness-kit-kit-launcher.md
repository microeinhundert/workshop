---
'@microeinhundert/harness-kit': patch
---

The `harness-kit` command now starts through the kit launcher that every kit of this family shares. A build that cannot run now says `harness-kit cannot run:`, why, and on a `Fix:` line the build to run. Setting `MICROEINHUNDERT_SOURCE=true` runs the kit from its source where the package holds it, without trying the build.
