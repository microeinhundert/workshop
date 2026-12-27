---
'@microeinhundert/harness-kit': patch
---

Two sessions that start at once no longer both report the same old session's state as removed: a sweep leaves a folder that another one set aside within the last minute to that sweep, and still removes one that a killed sweep left behind.
