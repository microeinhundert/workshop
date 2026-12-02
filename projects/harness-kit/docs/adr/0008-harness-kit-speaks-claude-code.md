# harness-kit targets Claude Code only and speaks its vocabulary

- Status: accepted
- Date: 2026-11-30
- Issue: #644 (part of #643)

## Context

The reference harness (`projects/harness-kit/docs/reference-harness/spec.md` §2.1) proposes neutral events (`pre_command`, `stop`) and decisions (`deny`, `block_stop`) mapped onto Claude Code underneath, so other agent runtimes could be served. This repository also serves Codex and ChatGPT, but only through instructions and MCP servers, not hooks.

## Decision

harness-kit supports Claude Code only. It models Claude Code's own hook events, payloads and output (`SessionStart`, `PreToolUse`, `Stop`, `hookSpecificOutput`, `permissionDecision`, exit 2), with no runtime abstraction layer. One module holds the Schema codecs that decode payloads and encode output, so nothing else knows the wire format and a second runtime would replace that module rather than the engine.

Policies still return harness-kit's own Decision (allow, deny, ask, context, block-stop), because the dispatcher has to merge the answers of several Policies before encoding one reply.

## Considered options

- **The spec's neutral event layer.** Rejected for now: it is a translation to build, test and keep in step for a runtime nobody uses here.
- **Raw Claude Code output from each Policy.** Rejected: Policies could not be merged, and every Policy would repeat the encoding rules.

## Consequences

- Event names in config and docs are Claude Code's.
- Supporting another runtime later means a second codec module and a mapping of its events onto the same Policies.
