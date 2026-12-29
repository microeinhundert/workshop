---
'@microeinhundert/harness-kit': minor
---

A Policy can run on `PostToolUseFailure`, Claude Code's event for a tool call that ran and failed: the call carries the tool, its input, the text of the `error` and whether it was aborted (`isInterrupt`), and the Policy's context or objection reaches the agent beside the error. `tools` applies to it as to the other tool events, and `harness-kit settings sync` writes its hook entry once a Policy runs on it. No built-in Policy does.

`HookInput` and `HookEvent` gain the event, so code that matches every case of either, as with `HookInputSchema.match`, needs a case for it before it type-checks again.
