---
'@microeinhundert/harness-kit': minor
---

`lint-on-stop` and `stop-command` can also hold a subagent before it reports: name its type in the new option `subagentTypes`, as in `subagentTypes: ['builder']`, and run `harness-kit settings sync`, which writes the hook for `SubagentStop`. A subagent is held for what it changed itself, in the working copy it ends in, and gives its whole report again once the check passes. In a working copy it shares with other agents, git cannot tell their uncommitted changes apart, so these are checked too. A held subagent takes its parent's time. Without the option nothing changes.

A Policy of your own that uses `stopCheck` on `SubagentStop` now judges a subagent by what that subagent changed, no longer by what its whole session did, and is no longer skipped for a subagent that runs in the background. `recordTouch` records a subagent's Touch as its own when the call you pass carries the `agentId`, which every `HookInput` does.

`HookInput` gains `agentTranscriptPath` on `SubagentStop`, the path of the subagent's own transcript, so code that builds such a call with `HookInputSchema.cases.SubagentStop.make` has to pass it.
