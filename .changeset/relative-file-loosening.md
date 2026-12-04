---
'@microeinhundert/harness-kit': patch
---

An extending configuration that repeats a central entry's `./` or `../` path word for word is now refused as a loosening, since the path would read the extending configuration's own file. An entry limited by `projectKind` now follows its fail mode when the project catalog cannot be read, instead of letting the call through.
