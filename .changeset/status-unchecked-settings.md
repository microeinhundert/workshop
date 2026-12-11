---
'@microeinhundert/release-kit': patch
---

`release-kit status` now lists the settings it could not check (a token or network refused the read) apart from the drifted ones, naming each environment and secret it left out, and still says how each lane is approved where the environments cannot be read.
