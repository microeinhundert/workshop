# External Policies and adapters

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** an external Policy or [adapter](../../../GLOSSARY.md#language) is an executable in any language. The kit runs it with the operation's name as its only argument; it reads one JSON object on standard input and writes one on standard output.

## External Policies and adapters speak one protocol

A Policy or an adapter (a tracker, a forge) may be an executable in any language. The kit calls it with `callExternal` as `<executable> <operation>`: the operation's name, such as `get_issue`, is its only argument, so a secret never goes on its command line. The executable reads one JSON object on standard input and prints one on standard output, and every message carries `"protocol": 1`:

| Exit | Standard output                                                                                    | The call                                                                                                                               |
| ---- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | `{"protocol": 1, "output": …}`                                                                     | returns `output`                                                                                                                       |
| 1    | `{"protocol": 1, "error": {"kind": …, "message": …}}`, the remote refused                          | fails with `ExternalNotFound` (`not_found`), `ExternalUnsupported` (`unsupported`) or `ExternalRefused` (`auth`, `invalid`, `network`) |
| 2    | anything; the reason on standard error, a local setup failure such as a missing CLI or credentials | fails with `ExternalSetupFailed`, as does an executable that cannot be started                                                         |
| else | —                                                                                                  | fails with `ExternalProtocolViolated`, as do a signal and a response its operation's schema does not read                              |

The request is `{"protocol": 1, "input": …}`; secrets the operation needs, such as a token, are fields of `input`. `not_found` has a failure of its own, so a caller can read it as "missing" and every other failure as "cannot tell". Every failure names its `adapter` (the executable's path, or `jira` and `gh` for the kit's own adapters, which run no executable of the protocol) and its `operation`, and its message starts with both (`<adapter> <operation>: …`). Each call runs under the `timeout` of its `ExternalExecutable` (`{executable, timeout}`), which the configuration gives; a call still running then is stopped and fails with `ExternalTimedOut`. Tests run small shell fixtures for each exit path.

- **An operation** is `defineOperation(name, inputSchema, outputSchema)` at module scope. Its wire names are snake_case, as `spec.md` §4 writes them; a schema maps them to camelCase with `Schema.encodeKeys` (`next_cursor` → `nextCursor` in `SEARCH_OPERATION`). Decoding ignores fields the schema does not name.
- **`capabilities`**, `{}` → `{operations: [...]}` (`CAPABILITIES_OPERATION`), is answered by every adapter. An adapter kind reads more fields of it (a tracker's `key_pattern`) with its own definition of the same operation. `callOrFallback` runs an operation's fallback when `capabilities` does not list it or the adapter answers it with `unsupported`: `countIssues` pages through `search` when a tracker has no `count`.
- **An external Policy** is `externalPolicy({id, events, tools, agentTypes, failMode, external})`: every call runs `<executable> decide` (`DECIDE_OPERATION`) with the hook call as `input`, in Claude Code's names of the fields `HookInputSchema` reads (`hook_event_name`, `session_id`, `tool_name`, `tool_input` with every field the tool was given …), and reads `{"decision": …}`, the same `Decision` an in-process Policy returns, tagged by `_tag` (`{"_tag": "Deny", "reason": …, "fix": …}`), and optionally `ownFix` (the fix is the executable's own, which an entry's `hint` leaves alone) and `facts`, placeholders an entry's `hint` may fill, which only a built-in constructor lists as `hintFacts`). Its `timeout` is the executable's, and any failure of the call is answered by its fail mode. It needs `ChildProcessSpawner`, provided where the Policies are listed.
- **`harness-kit protocol schema`** prints the JSON Schemas (draft 2020-12) generated from these Effect Schemas: the refusal and the request and response of every operation the kit calls, by the contract that answers it and the operation's name (`contracts.tracker.capabilities`, `contracts.forge.pr_get`), as `src/app/cli/protocol-command.ts` lists them. The contracts are `adapter` (the `capabilities` every adapter answers), `policy`, `tracker`, `forge` and `project`, so the same name may carry other messages in another contract: a tracker's `capabilities` adds `key_pattern`, `issue_url_template` and the write patterns.

An adapter (#657, #658) adds its operations to `src/features/<kind>/model/<kind>-operations.ts` with `defineOperation`, lists them under their contract in `src/app/cli/protocol-command.ts`, and calls them with `callExternal`, or with `callOrFallback` where the core has a fallback.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                                | Where                             |
| ----------------------------------- | --------------------------------- |
| Calling an executable               | `src/shared/api/external-call.ts` |
| The protocol's messages and Schemas | `src/shared/model/`               |
| `harness-kit protocol`              | `src/app/cli/`                    |

### Files named on this page

| Symbol                                                                | File                                               |
| --------------------------------------------------------------------- | -------------------------------------------------- |
| `callExternal`                                                        | `src/shared/api/external-call.ts`                  |
| `not_found`                                                           | `src/shared/model/protocol-failures.ts`            |
| `{executable, timeout}`                                               | `src/shared/model/protocol-message.ts`             |
| its tests                                                             | `tests/helpers/fixture-executables.ts`             |
| `next_cursor`                                                         | `src/features/tracker/model/tracker-operations.ts` |
| `callOrFallback`                                                      | `src/shared/lib/operation-fallback.ts`             |
| `countIssues`                                                         | `src/features/tracker/lib/issue-count.ts`          |
| `externalPolicy({id, events, tools, agentTypes, failMode, external})` | `src/features/hook/lib/external-policy.ts`         |
