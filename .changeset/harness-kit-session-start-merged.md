---
'@microeinhundert/harness-kit': patch
---

`lint-on-stop` and `stop-command` no longer hold a session for what others merged while it ran. `session-start`, the default `diffBase`, now moves on with the default branch of `origin`: what your checkout has taken in from there does not count as the session's change, and `{diff_base}` moves on with it. The session's own commits and edits still count, also after it has merged that branch in.
