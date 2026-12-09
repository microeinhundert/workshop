---
'@microeinhundert/release-kit': patch
---

`setup`, `plan` and `status` read the secrets of a repository a person owns, where GitHub used to refuse them with a 422 because release-kit also listed an organization's secrets the repository has none of.
