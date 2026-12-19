---
'@microeinhundert/workspace-checks': patch
---

The `workspace-checks` command now starts through the kit launcher that every kit of this family shares. A build that cannot run now says `workspace-checks cannot run:`, why, and on a `Fix:` line the build to run. Setting `MICROEINHUNDERT_SOURCE=true` runs the kit from its source where the package holds it, without trying the build.
