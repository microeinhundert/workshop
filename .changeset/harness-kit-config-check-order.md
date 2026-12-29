---
'@microeinhundert/harness-kit': patch
---

`config check` prints the adapters in the order the configuration names them, where it printed them in the order they answered, so two runs over one configuration read the same.
