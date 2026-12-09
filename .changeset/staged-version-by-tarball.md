---
'@microeinhundert/release-kit': patch
---

A release whose version npm already holds as staged gets past `Publish` and `release`: npm records a staged version's tarball, not its commit, so release-kit now counts it as this release's when its `shasum` is the tarball the run built, or, in a job without the build, when the release's tag is on the released commit. The reusable workflow's release job now reads `NPM_TOKEN` too, to list the staged versions.
