---
'@microeinhundert/release-kit': minor
---

`targets[].secrets.npmToken` is now read: the publish and deploy jobs of a target take their npm token from the secret it names (`secrets: inherit` in the thin workflow passes it), and the release job, one job for every target, from the secret of the first releasing target that names one; they read `NPM_TOKEN` where none does. The `plan` job's matrices carry the name, and it sets a `release-secret` output. Run `release-kit workflow` to update the repository's copy of the workflow.
