---
'@microeinhundert/harness-kit': patch
---

The refusal of a language interpreter run on code that names a protected place now says that the name alone is the cause, even in a string or a comment of code that writes another file (`self-protection` and `protected-paths`), and `self-protection`'s fix points such a change to the Edit or Write tool, which the kit judges by the file it writes.
