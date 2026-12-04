---
'@microeinhundert/harness-kit': minor
---

Add the `stage-scope` Policy: it refuses `git add -A`, `.`, a folder or `git commit -a` when it would stage files the session never wrote, lists them and asks for `git add <files>`; repeating the command confirms it. The kit now records each file a session writes, beside its Touches.
