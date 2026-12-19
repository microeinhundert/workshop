---
'@microeinhundert/harness-kit': patch
---

A configuration that overrides an entry of the configuration it extends, whose options do not decode, now blames the extended file that writes them, instead of the file that overrides the entry.
