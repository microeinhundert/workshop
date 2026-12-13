---
'@microeinhundert/release-kit': patch
---

The reusable workflow's jobs no longer restore or save npm's packages in the Actions cache on a self-hosted runner, where moving them can take longer than `npm ci`. GitHub-hosted jobs keep the cache. Run `npx release-kit workflow` after the update to write the new copy.
