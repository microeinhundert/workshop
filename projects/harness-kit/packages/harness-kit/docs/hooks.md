# Hook calls and Policies

Part of the [`@microeinhundert/harness-kit` documentation](../README.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** one hook call runs every [Policy](../../../GLOSSARY.md#language) that applies to it at once, merges their [Decisions](../../../GLOSSARY.md#language) into one answer and writes it the way Claude Code reads it. Only one module knows Claude Code's wire format, and the process can only ever end with 0 or 2, so a crash never lets a call through.

## A hook call runs every Policy that applies to it

![How one hook call is answered: Claude Code calls the hook, the codec decodes the payload, the dispatcher runs the matching Policies at once, their Decisions merge into a Verdict, and the codec writes it as exit 2 or exit 0](diagrams/hook-call.svg)

`harness-kit hook <event>` (`answerHook`) reads the payload, runs the Policies of the `HookPolicies` port (which the hook command fills from the configuration) and answers Claude Code.

- **A Policy** is an `id` (`PolicyIdSchema`), the `events` it runs for, optional matchers (`tools`: exact names or names with `*` for any run of characters, anywhere in the name, such as `mcp__tracker__*` or `mcp__*__createIssue`, applied on `PreToolUse` and `PostToolUse` only; `agentTypes`: the payload's `agent_type`), `run: (input: HookInput) => Effect<Decision, Error, R>`, a `failMode` (`open` or `closed`) and a `timeout`. `appliesTo(policy, input)` says whether it runs for a call. A Policy may also act once the call is answered, with `afterVerdict: (input, verdict) => Effect<void, Error, R>`, which gets the merged Verdict and cannot change it. A Policy whose `run` or `afterVerdict` needs services gets them where the list is built (`providePolicy(policy, services)`), so `HookPolicies` holds `Policy<never>`.
- **A Decision** (`DecisionSchema`, built with `DecisionSchema.cases.<Case>.make`) is `Allow`, `Deny { reason, fix }`, `Ask { reason, unresolved? }`, `Context { text }` or `BlockStop { reason, fix }`. A guard that asks because it cannot resolve a Bash call adds what it could not resolve and what it guards (`unresolved`), and the dispatcher merges such questions about one call into one that lists each construct once and everything the guards guard (`mergeDecisions`). A deny or block-stop cannot be built without the `fix` that clears it; the agent reads `<reason>\nFix: <fix>`.
- **The dispatcher** (`dispatchHook`) runs the matching Policies concurrently, each under its own `timeout`, and `mergeDecisions` merges their Decisions in the configured order into a `Verdict`: the first deny wins (the first Policy listed, not the first to finish), block-stop reasons and questions are joined, context is concatenated. Then every matching Policy with an `afterVerdict` gets the Verdict, concurrently and under its `timeout`, before the hook answers; a failure, a defect or a timeout of it is logged as `policy_after_verdict_failed` and changes nothing.
- **A Policy that fails, dies or runs out of time** follows its fail mode: `open` allows and logs `policy_failed_open` on standard error, annotated with the Policy and the problem (the error, the defect or the timeout), `closed` denies with the Policy's id and the problem. When the payload names the hook's event but lacks fields the Policies read, the dispatcher degrades (`dispatchUnreadHook`): no Policy runs, every `closed` Policy of the event denies and the `open` ones allow.

## Only the codec knows Claude Code's wire format

`src/features/hook/model/claude-code/` holds the Schema codecs and nothing else does: `hook-input-codec.ts` decodes the payloads of `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `Stop` and `SubagentStop` into `HookInput` (camelCase, tagged with `_tag` (the event, written as `hook_event_name`), optional fields as `Option`s, unknown fields ignored; a field a Policy needs is added there with its Claude Code name), and `hook-answer-codec.ts` encodes a Verdict per event (`encodeAnswer`):

| Event                  | Refusal (exit 2, standard error)   | Standard output, exit 0                                                                                                     |
| ---------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `PreToolUse`           | a deny or a block-stop             | a question as `hookSpecificOutput.permissionDecision: "ask"`; context as `hookSpecificOutput.additionalContext`             |
| `UserPromptSubmit`     | a deny, a block-stop or a question | context as `hookSpecificOutput.additionalContext`; nothing at all when every Policy allows, since stdout enters the context |
| `PostToolUse`          | never                              | an objection as `{"decision":"block","reason":…}`, with context beside it                                                   |
| `Stop`, `SubagentStop` | never                              | an objection as `{"decision":"block","reason":…}`; context is dropped, Claude Code takes none there                         |
| `SessionStart`         | never                              | every part of the Verdict as plain text, which Claude Code adds to the context                                              |

A session start never blocks: `answerHook` turns any failure or defect of a `SessionStart` call, an unreadable payload included, into a notice on standard output and exits 0. A refusal is the failure `HookRefused`, which is printed to standard error (by `withFailureReport` for a hook call the bin answers itself, by `Command.run` through the `hook` subcommand) before the teardown exits with 2.

## A hook fails closed

Claude Code lets a tool call run after any exit code other than 0 and 2, so the process never ends with another code: `failClosedTeardown` turns every failure, defect and interruption into 2, and the hook command appends `|| exit 2` for a crash before the program starts. A bin that is not there at all (`dist/cli.mjs` missing: a checkout installed without its build, a build that failed, a `git clean -fdx` or an `rm` of `dist/` or of `node_modules`) is answered without the kit, by the command's first step (`missingBinStep`, which `hookCommand` in `hook-settings.ts` writes):

- **Before a tool call it fails closed, the commands that restore the bin excepted.** `PreToolUse` is where the guards answer, so a missing bin must not switch them off: the step runs a one-line Node program (`node -e`, needing nothing of the kit) that reads the call and lets it run only when it is a Bash call whose command holds nothing but letters, digits, spaces and `._/@=-` (so no shell syntax: no `;`, `$(…)`, backticks, `${IFS}` or newline) and is, word for word, the project's install command (`npm ci` unless `settings sync` detects another package manager) or that package manager's `run build` of the kit itself (`-s`/`--silent` allowed): `-w`, `--workspace` or `--filter` with `@microeinhundert/harness-kit`, or `--prefix` with the kit's folder as the hook entries name its bin (`node_modules/@microeinhundert/harness-kit`), each also as `--option=value`; any other value, a bare `run build` and every other call, a chained `npm ci && …` and every edit included, is blocked with `harness-kit is not built, so its guards cannot judge this call, which is blocked: run <install command> (or <package manager> run build -w @microeinhundert/harness-kit) alone, from the project root, with no cd, &&, pipe or redirection; the Read, Grep and Glob tools still work. If an install or a build is running (in this checkout, by another agent too), it is the cause: wait for it to finish and retry, and this call will pass once the bin is back.` on standard error (a plugin's entries run a program of their own, `PLUGIN_RESTORE_ONLY_PROGRAM`, which takes the plugin's folder, `${CLAUDE_PLUGIN_ROOT}`, as a sixth argument, since the plugin's kit is installed there while the session works in another project: it lets through only `npm ci --prefix <plugin folder>` (or `--prefix=<plugin folder>`), no build, and says `run npm ci --prefix <plugin folder> alone, …`) and exit 2, and so is every call when Node cannot start (`|| exit 2`). A fresh checkout still installs: its first `npm ci` passes and builds the bin. A call of a tool that only fail-open Policies run for (no fail-closed one names it, exactly or by a prefix, and none runs for every tool), such as the `codegraph` Policy's `mcp__codegraph__codegraph_explore`, also passes, since no guard would judge it: `settings sync` passes those tools, Bash and the editing tools never among them, as the program's last argument. Tools the `PreToolUse` entry does not match (reading tools, for the repository's configuration) are not hooked, so reading stays free.
- **Every other event prints a note and goes on**: `harness-kit is not built, so its hooks do not run: install the dependencies with <install command>.` and exit 0, since nothing is guarded there and blocking a session start or a prompt would only hide the note.

**A stale bin is repaired the same way.** A bin older than the configuration (an untracked `dist/` left at the kit's old folder after a move, `node_modules` still linking there) runs, cannot load the configuration and answers with the broken configuration's Policy ([configuration.md](configuration.md)). That Policy lets the install and the kit's build through by the same rule (`isRestoreCommand`), so the install that relinks and rebuilds the kit is never refused by the kit it replaces. It assumes the kit's default folder for `--prefix`.

A bin older than this rule does not know it: remove the stale `dist/` in the same command that pulls the move.

**Recovering a bin that went missing.** The kit's build writes into a folder of its own beside `dist/` (`dist.next-<unique>/`) and puts it in the place of `dist/` only once every step has passed (`tooling/pack/staged-build.ts`), so a rebuild, or one that stops halfway, leaves the previous bin running (#1142); the bin goes missing where there was never a build (a fresh checkout before `npm ci`), or where the install removed the package's `node_modules` link. Every `PreToolUse` call is then blocked but the two commands that restore the bin, typed alone as the whole command from the project's root: the install command (`npm ci`) or the build of the kit (`npm run build -w @microeinhundert/harness-kit`).

The program judges the command's words and refuses shell syntax, so `cd <root> && npm run build -w @microeinhundert/harness-kit`, a build piped to `tail` and a build with `2>&1` are blocked like any other call; a session whose shell sits elsewhere needs a new session, which starts in the root. Once `dist/cli.mjs` is back, the hooks answer from the next call.

The kit's build output and its `node_modules` link are not a protected area of `self-protection`: what removes them most often is a command no write detection sees (the install itself, which replaces `node_modules`, `git clean`, a build tool), and refusing the routine `rm -rf node_modules` before a reinstall would cost more than it guards, while the fail-closed step above covers every way the bin goes missing. A missing or unknown subcommand or event fails with the command's help, so it blocks too; only the built-in `--help`, `--version` and `--wizard` succeed without answering a hook.

A failure the agent should read exposes `[CliError.userMessage]`, which is printed once to standard error (`HookInputInvalid` and `HookRefused`): by the command line, or, for a hook call the bin answers without it, by `withFailureReport` in the command line's format. Both print with the kit's `cliFormatter`, which writes a refusal as its message alone, `<reason>\nFix: <fix>`, byte for byte what the agent reads (`tests/app/cli.config.test.ts`), and any other user message under the command line's `ERROR` heading. `withFailureReport` loads that writer from a chunk of its own; where the chunk cannot load or the writer dies (an install that lost the chunk), it writes the message as it is, followed by a line that says the report could not load and why, so a hook never blocks in silence (`tests/app/cli.unloadable-report.test.ts`). Every other failure and every defect is written to standard error by `withFailureReport`, since `runMain`'s own report goes to standard output, which Claude Code does not show for a hook that blocks.

A standard input still open after 5 seconds fails too, so a stuck hook blocks instead of waiting for Claude Code to kill it, which would let the call through.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                           | Where                                  |
| ------------------------------ | -------------------------------------- |
| Dispatch, merge and the answer | `src/features/hook/`                   |
| Claude Code's wire format      | `src/features/hook/model/claude-code/` |
| The failures a hook reports    | `src/shared/model/hook-failures.ts`    |

### Files named on this page

| Symbol              | File                                                        |
| ------------------- | ----------------------------------------------------------- |
| `answerHook`        | `src/features/hook/lib/hook-answer.ts`                      |
| `HookPolicies`      | `src/features/hook/model/hook-policies.ts`                  |
| —                   | `src/features/hook/model/policy.ts`                         |
| `DecisionSchema`    | `src/features/hook/model/decision.ts`                       |
| `unresolved`        | `src/features/hook/model/unresolved-question.ts`            |
| `dispatchHook`      | `src/features/hook/lib/hook-dispatch.ts`                    |
| `mergeDecisions`    | `src/features/hook/model/verdict.ts`                        |
| `HookRefused`       | `src/shared/model/hook-failures.ts`                         |
| `missingBinStep`    | `src/features/settings/model/missing-bin.ts`                |
| its tests           | `tests/features/settings/model/hook-settings.shell.test.ts` |
| `withFailureReport` | `src/shared/lib/failure-report.ts`                          |
| `cliFormatter`      | `src/shared/lib/cli-formatter.ts`                           |
