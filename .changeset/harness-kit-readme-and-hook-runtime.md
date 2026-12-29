---
'@microeinhundert/harness-kit': patch
---

The README's setup runs `settings sync` before `config check`, which in a new repository fails until the settings are written, and the description of `hookRuntime` says that a hook whose Node is missing prints a note and lets the call go on.
