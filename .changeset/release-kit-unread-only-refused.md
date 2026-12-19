---
'@microeinhundert/release-kit': patch
---

`release-kit status` and the settings check of `plan` leave a read unread only where GitHub refused it (403, 404). A GitHub that did not answer after the retries, an answer that was cut off and one release-kit cannot read now fail the command with their own message and fix, instead of passing as "could not read" with exit 0.
