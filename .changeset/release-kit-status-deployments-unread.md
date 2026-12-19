---
'@microeinhundert/release-kit': patch
---

`release-kit status` no longer fails where the token may not read the repository's Deployments: it reports each lane's intended release and the versions awaiting approval as unconfirmed, with the refusal's message and fix, and still prints the dist-tags, the approval and the settings. The plan jobs still fail on that refusal, since they decide on the rejections the Deployments record.
