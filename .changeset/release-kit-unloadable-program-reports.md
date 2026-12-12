---
'@microeinhundert/release-kit': patch
---

A command line that fails to load (a chunk of the bundle a build left out) now prints which build to run and exits with 1, like every other failure of release-kit, instead of Node's unhandled-rejection stack trace.
