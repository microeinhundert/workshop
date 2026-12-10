---
'@microeinhundert/release-kit': minor
---

`targets[].secrets.npmToken` is now read: the publish, release and deploy jobs take their npm token from the secret it names (`secrets: inherit` in the thin workflow passes it, and a job whose named secret is empty fails saying so); `NPM_TOKEN` where none is named. The release job lists the staged versions of every target with one token, so the configuration is refused when npm targets of a Project name different secrets (split them into Projects); the name must be a GitHub secret name. The `plan` job's matrices carry the name, and it sets a `release-secret` output. Run `release-kit workflow` to update the repository's copy of the workflow.
