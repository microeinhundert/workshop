---
'@microeinhundert/release-kit': minor
---

The reusable workflow takes a `runs-on` input: the runner of every job but publish and deploy, as JSON (`runs-on: '["self-hosted", "linux"]'`), GitHub-hosted where it is left out. Publish and deploy stay on a GitHub-hosted runner, since npm's trusted publishing and provenance accept no self-hosted one. Run `npx release-kit workflow` after the update to write the new copy.
