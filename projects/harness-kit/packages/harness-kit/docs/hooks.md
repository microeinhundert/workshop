# Hook calls and Policies

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** one hook call runs every [Policy](../../../GLOSSARY.md#language) that applies to it at once, merges their [Decisions](../../../GLOSSARY.md#language) into one answer and writes it the way Claude Code reads it. Only one module knows Claude Code's wire format, and the process can only ever end with 0 or 2, so a crash never lets a call through.

## A hook call runs every Policy that applies to it

![How one hook call is answered: Claude Code calls the hook, the codec decodes the payload, the dispatcher runs the matching Policies at once, their Decisions merge into a Verdict, and the codec writes it as exit 2 or exit 0](diagrams/hook-call.svg)

`harness-kit hook <event>` (`answerHook`) reads the payload, runs the Policies of the `HookPolicies` port (which the hook command fills from the configuration) and answers Claude Code.

- **A Policy** is an `id` (`PolicyIdSchema`), the `events` it runs for, optional matchers (`tools`: exact names or names with `*` for any run of characters, anywhere in the name, such as `mcp__tracker__*` or `mcp__*__createIssue`, applied on the events of a tool call only, `PreToolUse`, `PostToolUse` and `PostToolUseFailure` (`TOOL_EVENTS`); `agentTypes`: the payload's `agent_type`), `run: (input: HookInput) => Effect<Decision, Error, R>`, a `failMode` (`open` or `closed`) and a `timeout`. `appliesTo(policy, input)` says whether it runs for a call. A Policy may also act once every Policy has decided, with `afterVerdict: (input, verdict) => Effect<void, Error, R>`, which gets the merged Verdict and cannot change what it decides. A Policy whose `run` or `afterVerdict` needs services gets them where the list is built (`providePolicy(policy, services)`), so `HookPolicies` holds `Policy<never>`.
- **A Decision** (`DecisionSchema`, built with `DecisionSchema.cases.<Case>.make`) is `Allow`, `Deny { reason, fix }`, `Ask { reason }`, `Context { text }` or `BlockStop { reason, fix }`. A deny or block-stop cannot be built without the `fix` that clears it; the agent reads `<reason>\nFix: <fix>`.
- **The dispatcher** (`dispatchHook`) runs the matching Policies concurrently, each under its own `timeout`, and `mergeDecisions` merges their Decisions in the configured order into a `Verdict`: the first deny wins (the first Policy listed, not the first to finish), block-stop reasons and questions are joined, context is concatenated. Then every matching Policy with an `afterVerdict` gets the Verdict, concurrently and under its `timeout`, before the hook answers; a failure, a defect or a timeout of it is logged as `policy_after_verdict_failed` and changes nothing.
  - **What such a step finds out for the agent** it says with `tellAgent`, and the dispatcher adds it to the context of the answer, in the configured order (`AgentNotes`, one list for each Policy of the call); a `Stop` drops it, as it drops any context.
  - **The Policies of one call share** each read of a transcript (`CallTranscripts`, which `transcriptText` reads through).
  - **After a session start's Policies have decided**, the hook sweeps old session state ([Each session keeps its own state](session.md#each-session-keeps-its-own-state-and-a-stop-check-judges-only-what-it-touched)).
- **A Policy that fails, dies or runs out of time** follows its fail mode: `open` allows and logs `policy_failed_open` on standard error (which, for a call that exits 0, is in Claude Code's debug log and is not told to the agent), annotated with the Policy and the problem (the error, the defect or the timeout), `closed` denies with the Policy's id and the problem. When the payload names the hook's event but lacks fields the Policies read, the dispatcher degrades (`dispatchUnreadHook`): no Policy runs, every `closed` Policy of the event denies and the `open` ones allow.

## Only the codec knows Claude Code's wire format

`src/features/hook/model/claude-code/` holds the Schema codecs and nothing else does: `hook-input-codec.ts` decodes the payloads of `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `Stop` and `SubagentStop` into `HookInput` (camelCase, tagged with `_tag` (the event, written as `hook_event_name`), optional fields as `Option`s, unknown fields ignored; a field a Policy needs is added there with its Claude Code name; `tool-input-codec.ts` does the same for the input of a tool call), and `hook-answer-codec.ts` encodes a Verdict per event (`encodeAnswer`):

| Event                               | Refusal (exit 2, standard error)   | Standard output, exit 0                                                                                                                                                                               |
| ----------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PreToolUse`                        | a deny or a block-stop             | a question as `hookSpecificOutput.permissionDecision: "ask"`, and again for the agent before any context in `hookSpecificOutput.additionalContext`; context as `hookSpecificOutput.additionalContext` |
| `UserPromptSubmit`                  | a deny, a block-stop or a question | context as `hookSpecificOutput.additionalContext`; nothing at all when every Policy allows, since stdout enters the context                                                                           |
| `PostToolUse`, `PostToolUseFailure` | never                              | an objection as `{"decision":"block","reason":…}`, with context beside it                                                                                                                             |
| `Stop`, `SubagentStop`              | never                              | an objection as `{"decision":"block","reason":…}`; context is dropped, Claude Code takes none there                                                                                                   |
| `SessionStart`                      | never                              | every part of the Verdict as plain text, which Claude Code adds to the context                                                                                                                        |

Claude Code sends `PostToolUseFailure`, and no `PostToolUse`, for a tool call that ran and failed, with the text of the `error` in place of the tool's answer; a call refused before it ran sends neither. Its hooks reference (code.claude.com/docs/en/hooks) lists only `additionalContext` in the event's own section and `decision: "block"` too in its table of every event. Claude Code 2.1.358 hands the agent both, observed with a hook that printed each for a failed `Bash` call, so the event is answered as `PostToolUse` is. No Policy of the kit runs on it.

Claude Code shows a question's `permissionDecisionReason` to the user alone, so the agent of a call the user declines would learn only that it was declined. The codec therefore also hands the question to the agent, as the start of the call's `additionalContext`, with what to do if the user declined (`questionForAgent`).

A session start never blocks: `answerHook` turns any failure or defect of a `SessionStart` call, an unreadable payload included, into a notice on standard output and exits 0. A refusal is the failure `HookRefused`, which is printed to standard error (by `withFailureReport` for a hook call the bin answers itself, by `Command.run` through the `hook` subcommand) before the teardown exits with 2.

## A hook fails closed

Claude Code lets a tool call run after any exit code other than 0 and 2, so the process never ends with another code: `failClosedTeardown` (of `@microeinhundert/effect-kit`, which the kit re-exports) turns every failure, defect and interruption into 2.

A bin that is not there at all (`dist/cli.mjs` missing: a checkout installed without its build, a build that failed, a `git clean -fdx` or an `rm` of `dist/` or of `node_modules`) is answered without the kit, by the command's first step (`missingBinStep`, which `hookCommand` in `hook-settings.ts` writes): on every event it prints `harness-kit is not built, so its hooks do not run: install the dependencies with <install command> --prefix <root>.` and exits 0, so the session goes on.

A Node runtime that is missing does the same (`missingRuntimeStep`).

Nothing the kit decides is needed to keep a session safe: the permission rules and the sandbox `settings sync` wrote are Claude Code's, and they hold whether or not the bin runs ([A broken configuration fails open](protection.md#a-broken-configuration-fails-open)).

**Why the install names the root (#1871).** npm runs a bare `npm ci` whose shell sits in a workspace folder (or any folder below one) for that workspace alone: `@npmcli/config`'s `loadLocalPrefix` walks up to the workspace root and sets the workspace as an implicit filter. That install drops what the workspace does not need, the kit's link and `turbo` included, so the root's `prepare` fails and the bin stays missing. A `--prefix` on the command line sets the prefix before that walk and returns, so `npm ci --prefix <root>` installs the whole project from any folder, and every note names it.

**A stale install is named at a session start.** For an npm project (`recordsInstall` of its package manager), the `SessionStart` entry runs another one-line Node program before the kit (`installCheckStep`, `npm-install-check.ts`): it compares the record of the last install, `node_modules/.package-lock.json`, with `package-lock.json` over the installed packages (the entries below a `node_modules/`), and finds an entry missing (unless optional, which an install skips on another platform), one whose version, source or link differs, or one the lockfile no longer lists.

Then it prints `The installed dependencies do not match package-lock.json (<n> packages missing or different, such as <first three>), so commands and harness-kit may fail with Cannot find package: run npm ci --prefix <root> alone, from any folder, before anything else, once no other install or check runs in this checkout. harness-kit skipped its session-start checks.` and the hook ends there with 0, since the kit may not load its configuration in that state (a cached container whose `node_modules` predates a new workspace the configuration imports). It lives in the settings, not the kit, so it also judges a checkout whose kit the stale install built. It does not run the install itself: a session start has 60 seconds, an install takes minutes, and an install beside another one or a root check gets killed for memory (#1511) or empties `node_modules` under other agents (#1477).

**Recovering a bin that went missing.** The kit's build writes into a folder of its own beside `dist/` (`dist.next-<unique>/`) and puts it in the place of `dist/` only once every step has passed (`tooling/pack/staged-build.ts`), so a rebuild, or one that stops halfway, leaves the previous bin running (#1142); the bin goes missing where there was never a build (a fresh checkout before `npm ci`), or where the install removed the package's `node_modules` link. Until the install that names the root (`npm ci --prefix <root>`) or the build of the kit (`npm run build -w @microeinhundert/harness-kit`) brings it back, the hooks print their note and the Policies do not run.

A missing or unknown subcommand or event fails with the command's help (exit 2); only the built-in `--help`, `--version` and `--wizard` succeed without answering a hook.

A failure the agent should read exposes `[CliError.userMessage]`, which is printed once to standard error (`HookInputInvalid` and `HookRefused`): by the command line, or, for a hook call the bin answers without it, by `withFailureReport` in the command line's format. Both print with the kit's `cliFormatter`, which writes a refusal as its message alone, `<reason>\nFix: <fix>`, byte for byte what the agent reads (`tests/app/cli.config.test.ts`), and any other user message under the command line's `ERROR` heading.

`withFailureReport` loads that writer from a chunk of its own; where the chunk cannot load or the writer dies (an install that lost the chunk), it writes the message as it is, followed by a line that says the report could not load and why, and by one that says a rebuild of the kit running at the same moment can cause it, so a hook never blocks in silence (`tests/app/cli.unloadable-report.test.ts`).

Every other failure and every defect is written to standard error by `withFailureReport`, since `runMain`'s own report goes to standard output, which Claude Code does not show for a hook that blocks.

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
| `dispatchHook`      | `src/features/hook/lib/hook-dispatch.ts`                    |
| `mergeDecisions`    | `src/features/hook/model/verdict.ts`                        |
| `tellAgent`         | `src/features/hook/lib/agent-notes.ts`                      |
| `HookRefused`       | `src/shared/model/hook-failures.ts`                         |
| `missingBinStep`    | `src/features/settings/model/missing-bin.ts`                |
| its tests           | `tests/features/settings/model/hook-settings.shell.test.ts` |
| `withFailureReport` | `src/shared/lib/failure-report.ts`                          |
| `cliFormatter`      | `src/shared/lib/cli-formatter.ts`                           |
