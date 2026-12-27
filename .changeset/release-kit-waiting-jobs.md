---
'@microeinhundert/release-kit': patch
---

A release job that waits for another run is no longer cancelled when a third one comes, which could leave a version unreleased without a word: up to 100 jobs now wait for their turn in each of the workflow's concurrency groups (`queue: max`). Run `npx release-kit workflow` after the update to write the new copy and commit it. actionlint 1.7.12 does not know `queue` yet, so a repository that lints its workflows with it has to ignore `unexpected key "queue"`.
