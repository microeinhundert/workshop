# @studio/claude-hooks

The repository's Claude Code hooks, written with Effect. The hooks form one command line built with `effect/cli` (`src/app/cli.ts`), one subcommand per hook: a hook's configuration runs `node "$CLAUDE_PROJECT_DIR/packages/claude-hooks/src/app/cli.ts" <hook>` (Node.js 26 runs the TypeScript directly), a guard with `|| exit 2` appended, and the hook talks to Claude Code through its standard input, standard output, standard error and exit code. The package carries the Turborepo tag `tooling`.

## Hooks

| Subcommand                       | Configured in                                                                                                                   | What it does                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `codegraph-session-start <root>` | `SessionStart` (every source) of [`.claude/settings.json`](../../.claude/settings.json), with `$CLAUDE_PROJECT_DIR` as the root | Runs the root's pinned `codegraph sync`, so edits made while no CodeGraph MCP server watched the checkout reach the index, and prints the context that tells the agent to ask CodeGraph first (`codegraph_explore`, or `npx codegraph explore` without the MCP server). A failed, missing or slow sync (over 45 s) never stops the session; the context then says how to sync by hand. |
| `verifier-bash-guard`            | `PreToolUse` (matcher `Bash`) of [`verifier`](../../.agents/agents/verifier.md)                                                 | Lets the verifier subagent run `npm run check`, `lint`, `test`, `fmt:check` and `boundaries` (with arguments free of shell syntax), `git status`, `diff`, `log` and `show` and `node -v`, and blocks every other command.                                                                                                                                                              |

## How a guard decides

- `src/app/cli/claude-hooks-command.ts`: `claudeHooksCommand`, the `claude-hooks` command with one subcommand per hook; `src/app/cli/` holds the subcommands (`codeGraphSessionStartCommand`, `verifierBashGuardCommand`).
- `src/features/verifier/model/bash-tool-call.ts`: `BashToolCallSchema`, the part of the PreToolUse input a Bash guard reads (`tool_name` `Bash`, `tool_input.command`), and `decodeBashToolCall`, which decodes standard input through it.
- `src/features/verifier/model/verifier-commands.ts`: `admitVerifierCommand(command)`, a `Result` of the trimmed command or a `CommandRefused` that names the commands the verifier may run.
- `src/features/verifier/lib/verifier-command-guard.ts`: `guardVerifierCommand`, the hook's program on the `Stdio` service: read standard input, decode and admit; a refusal fails with a message that the command line prints to standard error, where Claude Code shows it to the agent.
- `src/shared/model/hook-failures.ts`: `CommandRefused` and `HookInputInvalid` (unreadable input, text that is not JSON, or another tool's call). Each exposes its message as `[CliError.userMessage]`, so `Command.run` prints it once to standard error with the CLI's formatter and fails with the same tagged error.
- `src/features/codegraph/api/codegraph-sync.ts`: `syncCodeGraph(root)`, which runs `<root>/node_modules/.bin/codegraph sync <root>` through `ChildProcessSpawner` within `SYNC_TIMEOUT` and fails with `CodeGraphSyncFailed` (from `src/shared/model/hook-failures.ts`) carrying what went wrong; `src/features/codegraph/model/codegraph-context.ts`: `syncedContext` and `unsyncedContext`, the text Claude Code adds to the session; `src/features/codegraph/lib/codegraph-session-start.ts`: `startCodeGraphSession(root)`, which syncs and prints the matching context to standard output.
- `src/shared/lib/fail-closed-teardown.ts`: `failClosedTeardown`, which ends every hook's process with exit code 0 on success and 2, the code that blocks a guarded call, on every other outcome. `codegraph-session-start` guards nothing and turns every sync failure, a crash included, into context, so it ends with 0 unless its root argument is missing.

A guard fails closed. Claude Code lets a tool call run after any exit code other than 0 and 2, so the hook's process never ends with another code: `failClosedTeardown` covers the program's failures, defects and interruptions, and the hook command appends `|| exit 2` for a crash before the program starts, such as a Node.js too old to load TypeScript. A missing or unknown subcommand fails with the command's help, so it blocks too. Only the built-in `--help`, `--version` and `--wizard` flags end successfully without running a hook, so a hook's configuration never passes them.

## Development

The package follows the code rules of `apps/site/CONVENTIONS.md`, and its `tests/` mirror its `src/`, which the Site's `tests/tooling/test-layout.test.ts` checks. `src/app/cli.ts` is the only entry point; it starts the runtime and has no tests of its own. `tests/app/cli/claude-hooks-command.test.ts` runs the command tree with `Command.runWith`, and `tests/app/cli/claude-hooks-command.output.test.ts` checks what it prints in a suite of its own, because the cases of one `layer(…)` suite share a `TestConsole`. `tests/helpers/` holds the hook's standard input (`hook-input.ts`), the command-line run (`claude-hooks-run.ts`) and a temporary repository root with a stand-in `codegraph` that records its arguments (`fake-codegraph.ts`).

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the Effect language service and the type check
npm test             # every suite
```
