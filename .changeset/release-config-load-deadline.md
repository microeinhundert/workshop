---
'@microeinhundert/release-kit': patch
---

A `release.config.ts` that does not finish loading within 5 seconds, or that throws while it is read, now fails the command with a fix instead of holding the job until its timeout or crashing it.
