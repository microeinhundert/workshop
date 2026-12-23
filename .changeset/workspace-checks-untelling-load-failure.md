---
'@microeinhundert/workspace-checks': patch
---

A command that throws a value with no conversion to a text while it loads, such as an object without a prototype, ends with exit code 2 and says what was thrown. It ended with Node's 1 before, which reads as Violations.
