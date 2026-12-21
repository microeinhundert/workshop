---
'@microeinhundert/harness-kit': patch
---

A Policy override reads its sources only up to the first one that is on: a failing read of the allow file no longer fails the check when the environment variable already turned the override on.
