---
'@microeinhundert/harness-kit': minor
---

A Policy entry takes `projectKind` (a kind name or a list), which limits it to repositories the project catalog resolves to a project of that kind; the Policy then works at the repository root, and a repository the catalog does not resolve does not run it. Combined with `stack` or `whenFile`, both must hold. `harness-kit explain` says why an entry ran or was skipped by its kind.
