---
'@microeinhundert/release-kit': patch
---

A release of a scoped npm package that was never published gets past planning: npmjs.org answers an anonymous read of its dist-tags with 401, which release-kit now reads as no dist-tags when the package itself is not on the registry.
