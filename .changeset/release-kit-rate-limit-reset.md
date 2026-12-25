---
'@microeinhundert/release-kit': patch
---

The wait for a spent GitHub rate limit reads `x-ratelimit-reset` only as a whole number of seconds; any other value counts as no reset, so the next try comes after the ordinary pause.
