---
'@microeinhundert/harness-kit': minor
---

`whenFile` of a formatter in `format-on-edit` and of a linter in `lint-on-stop` takes a list of names beside a single one, as in `whenFile: ['.prettierrc', '.prettierrc.json']`: the tool runs where the folder holds any one of them. A single name works as before.
