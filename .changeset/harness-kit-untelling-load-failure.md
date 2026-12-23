---
'@microeinhundert/harness-kit': patch
---

A hook whose program throws a value that has no conversion to a text while it loads, such as an object without a prototype, still blocks with exit code 2 and says what was thrown. It ended with Node's 1 before, which lets the tool call through.
