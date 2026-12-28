---
'@microeinhundert/harness-kit': patch
---

A local pin of the `toolchain` Policy that writes the default `match: 'exact'` out is no longer reported as loosening a pin of the extended configuration that leaves `match` out, nor the other way round. Both say the same.
