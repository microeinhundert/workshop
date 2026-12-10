---
'@microeinhundert/release-kit': patch
---

A version set in a manifest is no longer released while a pending changeset bumps its workspace. The plan holds it back with a notice, so that the release pull request versions the changesets and merging it releases the new version, instead of a release that ships changes its changesets leave pending for the next one. A version already staged or tagged is finished as before.
