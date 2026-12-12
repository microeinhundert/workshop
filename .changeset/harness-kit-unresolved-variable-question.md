---
'@microeinhundert/harness-kit': patch
---

The question about a write target whose variable cannot be resolved no longer says the line gives it no value when the line does assign one: it now reads "`$f` holds no value harness-kit can read off the line; write the path out", which also holds for a value with a blank or a quote and for a loop list.
