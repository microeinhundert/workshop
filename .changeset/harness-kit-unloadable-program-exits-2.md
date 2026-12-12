---
'@microeinhundert/harness-kit': patch
---

A command line that fails to load (a chunk of the bundle a build left out) now says so with the build to run and exits with 2, like every other failure of the kit, instead of Node's unhandled-rejection exit 1 and stack trace.
