---
'@microeinhundert/release-kit': patch
---

The reusable workflow's jobs restore and save npm's packages in the Actions cache on every runner again, a self-hosted one included. Run `npx release-kit workflow` after the update to write the new copy.
