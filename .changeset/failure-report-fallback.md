---
'@microeinhundert/harness-kit': patch
---

A hook that blocks always says why on standard error. Where the chunk that formats a refusal or another failure's message could not load (an install that lost it), the hook exited 2 with nothing on standard error, so the agent could not tell a refusal from a broken install; it now writes the message as it is, followed by a line saying the report could not load and why.
