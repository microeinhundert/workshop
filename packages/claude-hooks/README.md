# @studio/claude-hooks

The repository's Claude Code hooks, written with Effect. Each hook is a script under `src/hooks/` that Claude Code runs with `node` (Node.js 26 runs the TypeScript directly) and that talks to Claude Code through its standard input, standard error and exit code. The package carries the Turborepo tag `tooling`.

## Hooks

| Hook                               | Configured in                                                                   | What it does                                                                                                                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/hooks/verifier-bash-guard.ts` | `PreToolUse` (matcher `Bash`) of [`verifier`](../../.agents/agents/verifier.md) | Lets the verifier subagent run `npm run check`, `lint`, `test`, `fmt:check` and `boundaries` (with arguments free of shell syntax), `git status`, `diff`, `log` and `show` and `node -v`, and blocks every other command. |

## How a guard decides

- `src/bash-tool-call.ts`: `BashToolCallSchema`, the part of the PreToolUse input a Bash guard reads (`tool_name` `Bash`, `tool_input.command`), and `decodeBashToolCall`, which decodes standard input through it.
- `src/verifier-commands.ts`: `admitVerifierCommand(command)`, a `Result` of the trimmed command or a `CommandRefused` that names the commands the verifier may run.
- `src/verifier-command-guard.ts`: `guardVerifierCommand`, the hook's program on the `Stdio` service: read standard input, decode, admit, and print the reason of a refusal to standard error, where Claude Code shows it to the agent.
- `src/hook-failures.ts`: `CommandRefused` and `HookInputInvalid` (unreadable input, text that is not JSON, or another tool's call).
- `src/fail-closed-teardown.ts`: `failClosedTeardown`, which ends the process with exit code 0 on success and 2, the code that blocks the call, on every other outcome.

A guard fails closed. Claude Code lets a tool call run after any exit code other than 0 and 2, so the hook's process never ends with another code: `failClosedTeardown` covers the program's failures, defects and interruptions, and the hook command appends `|| exit 2` for a crash before the program starts, such as a Node.js too old to load TypeScript.

## Development

The package follows the code rules of `apps/site/CONVENTIONS.md`, and its `tests/` mirror its `src/`, which the Site's `tests/tooling/test-layout.test.ts` checks. `src/hooks/` holds only entry points, which start the runtime and have no tests of their own.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the Effect language service and the type check
npm test             # every suite
```
