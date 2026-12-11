---
'@microeinhundert/harness-kit': minor
---

A `PreToolUse` question now reaches the agent too: besides the permission prompt the user answers, the hook adds the question to the call's `additionalContext`, before any Policy context, so an agent whose call the user declined learns why and can rewrite it.
