---
'@microeinhundert/release-kit': minor
---

`release-kit workflow` writes the workflow the installed release-kit ships to `.github/workflows/release-kit.yml` where it is missing or differs. It reads and writes only files, so it needs no token and no configuration: after a dependency bot updates release-kit, run it on the bot's branch and push the copy. The fix that the jobs and `release-kit check` print for a stale copy now names it.
