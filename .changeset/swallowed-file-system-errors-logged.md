---
'@microeinhundert/harness-kit': patch
---

A `package.json` that cannot be read or decoded during package-manager detection, and a lockfile or package folder the half-install check cannot read, are now logged as warnings (`package_manifest_unreadable`, `missing_packages_check_failed`) instead of being dropped silently; the detection and the check still go on as before, and a missing `package.json` is still not logged.
