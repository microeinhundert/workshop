---
'@microeinhundert/harness-kit': patch
'@microeinhundert/release-kit': patch
'@microeinhundert/workspace-checks': patch
---

A configuration whose load rejects with Effect's `Fiber.runLoop: Not a valid effect` as a bare string, as Effect's runtime rejects it, now names a rebuild as the possible cause like the `Error` form, and a `TypeError` reading `bind` of `null` or any other bug of the configuration is no longer told to retry.
