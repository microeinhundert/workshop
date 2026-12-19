---
'@microeinhundert/release-kit': patch
---

A configuration whose first `release` lane has `approval: false` while an npm target is released into it is refused, with a fix that names `approval: true`: npm stages every version into that lane until a maintainer approves it, so `false` could only be misleading.
