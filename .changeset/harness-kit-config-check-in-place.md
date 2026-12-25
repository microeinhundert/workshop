---
'@microeinhundert/harness-kit': patch
---

`harness-kit config check --config <file>` checks the file as if it lay in place of the configuration your hooks run, so a proposed configuration passes or fails by what it holds. Before, every file outside its place failed, whatever it held. To check that the hooks run that very file, use `harness-kit settings check --config <file>`.
