# @studio/harness-kit

A configurable kit for agent-harness guardrails on Effect: Claude Code hooks answered by one `effect/cli` command line, `harness-kit` (`src/app/cli.ts`), which runs from its bundled build. A hook configuration runs `node "<package>/dist/cli.mjs" hook <event> || exit 2` with the event's payload on standard input, and the hook answers Claude Code through its standard output, standard error and exit code. The design is spec #643 and `docs/adr/0008`–`0012`; the terms are in `GLOSSARY.md`.

## The bin runs from one bundled build

`npm run build` (`vp pack`, configured in `vite.config.ts`) bundles every entry of `tooling/pack/package-entries.ts` into `dist/` in one run, dependencies included, and turbo builds it before the package's tests. The bin and the subpath exports point at that output; their types come from the source, through the `types` condition of each export, so type checks need no build.

| Entry             | Source                       | Published as                                                                                                        |
| ----------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `cli`             | `src/app/bin.ts`             | bin `harness-kit`, which turns on Node's compile cache and loads `src/app/cli.ts`                                   |
| `harness-kit`     | `src/app/harness-kit.ts`     | `@studio/harness-kit`                                                                                               |
| `effect`          | `src/app/effect.ts`          | `@studio/harness-kit/effect`, the pinned Effect                                                                     |
| `effect/<module>` | `src/app/effect-<module>.ts` | `@studio/harness-kit/effect/<module>` for `cli`, `process`, `testing` and `platform-node` (`@effect/platform-node`) |
| `testing`         | `src/app/testing.ts`         | `@studio/harness-kit/testing`                                                                                       |

Because the entries are built together, Effect sits in chunks they share: a configuration or custom policy that imports `@studio/harness-kit/effect` or one of its subpaths, instead of `effect` itself, runs on the copy the bin has already loaded, never a second one (`tests/app/effect.test.ts`). A policy that needs another Effect subpath gets it as one more `effect/<module>` entry. The entries re-export, which `studio/no-re-export` forbids elsewhere; they are exempt in `vite.config.ts` as the entry of `@studio/effect-kit` is, and the `effect` entries are exempt from `oxc/no-barrel-file` too, since the bundle, not Node, resolves its modules.

## A hook call runs every Policy that applies to it

`harness-kit hook <event>` (`answerHook`, `src/features/hook/lib/hook-answer.ts`) reads the payload, runs the Policies of the `HookPolicies` port (`src/features/hook/model/hook-policies.ts`, which the hook command fills from the configuration) and answers Claude Code.

- **A Policy** (`src/features/hook/model/policy.ts`) is an `id` (`PolicyIdSchema`), the `events` it runs for, optional matchers (`tools`: exact names or a prefix ending in `*` such as `mcp__tracker__*`, applied on `PreToolUse` and `PostToolUse` only; `agentTypes`: the payload's `agent_type`), `run: (input: HookInput) => Effect<Decision, Error, R>`, a `failMode` (`open` or `closed`) and a `timeout`. `appliesTo(policy, input)` says whether it runs for a call. A Policy whose `run` needs services gets them where the list is built, so `HookPolicies` holds `Policy<never>`.
- **A Decision** (`DecisionSchema` in `src/features/hook/model/decision.ts`, built with `DecisionSchema.cases.<Case>.make`) is `Allow`, `Deny { reason, fix }`, `Ask { reason }`, `Context { text }` or `BlockStop { reason, fix }`. A deny or block-stop cannot be built without the `fix` that clears it; the agent reads `<reason>\nFix: <fix>`.
- **The dispatcher** (`dispatchHook` in `src/features/hook/lib/hook-dispatch.ts`) runs the matching Policies concurrently, each under its own `timeout`, and `mergeDecisions` (`src/features/hook/model/verdict.ts`) merges their Decisions in the configured order into a `Verdict`: the first deny wins (the first Policy listed, not the first to finish), block-stop reasons and questions are joined, context is concatenated.
- **A Policy that fails, dies or runs out of time** follows its fail mode: `open` allows and logs `policy_failed_open` on standard error, annotated with the Policy and the problem (the error, the defect or the timeout), `closed` denies with the Policy's id and the problem. When the payload names the hook's event but lacks fields the Policies read, the dispatcher degrades (`dispatchUnreadHook`): no Policy runs, every `closed` Policy of the event denies and the `open` ones allow.

## A hook runs the Policies of its configuration

`PolicySource` (`src/features/config/lib/policy-source.ts`, provided in `src/app/cli.ts`) gives the hook its Policies from a configuration:

- **Discovery** (`config-discovery.ts`): the path `--config <path>` names (a global flag of every subcommand; a plugin's hooks pass `${CLAUDE_PLUGIN_ROOT}/harness.config.ts`), else `harness.config.ts` or `harness.config.json` in the repository root, the folder `CLAUDE_PROJECT_DIR` names (else the working directory). Both files at the root is an error.
- **Loading** (`config-module.ts`, `config-loading.ts`): a `.json` file is parsed, any other is imported by Node (type stripping for `.ts`), and its default export decoded by `HarnessConfigSchema` (`src/features/config/model/harness-config.ts`), which refuses unknown keys. `defineConfig({ … })` from `@studio/harness-kit` types it where it is written. Loading has 5 seconds.
- **Entries** are either data that names a constructor (`{ use, id, options, failMode?, timeoutMillis? }`, the same in TypeScript and JSON) or a Policy written in code, beside them in a TypeScript configuration, which imports Effect from `@studio/harness-kit/effect`. A constructor (`policyConstructor({ name, options, make, failMode, timeout, loosenings? })`, `policy-constructor.ts`) decodes its options and builds the Policy; the kit's own are listed in `BUILT_IN_CONSTRUCTORS`.
- **`extend`** names a configuration, relative to the file, that this one may only tighten (`config-extension.ts`, `config-entries.ts`): every extended Policy stays; a local entry with the id of one must use the same constructor and may close its fail mode, lengthen its timeout and change options only where the constructor's `loosenings` finds nothing loosened (without `loosenings`, the options must stay as they are); other local entries add Policies. A loosening entry fails the configuration with `ConfigLoosened`, naming each loosening.
- **A broken configuration** (missing, unloadable, invalid or loosening; `src/features/config/model/config-failures.ts`) is answered by `brokenConfigPolicies` (`broken-config-policy.ts`) in place of the configured Policies: a tool call is denied with the error and its fix, except the reading tools, read-only Bash commands (a plain pipeline of reading programs, judged on its text in `read-only-command.ts`), `harness-kit config check` and edits of the configuration's files; a session start and a prompt get the error as context; a stop and a finished tool call are never blocked.

The bin turns on Node's compile cache (`src/app/bin.ts`) before it loads the command line, so a warm hook reuses the compiled bundle and the type-stripped `harness.config.ts`: with a TypeScript configuration that imports the kit and its Effect, a warm `PreToolUse` hook takes about 130 ms with the cache against about 205 ms without.

## Only the codec knows Claude Code's wire format

`src/features/hook/model/claude-code/` holds the Schema codecs and nothing else does: `hook-input-codec.ts` decodes the payloads of `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `Stop` and `SubagentStop` into `HookInput` (camelCase, told apart by `event`, optional fields as `Option`s, unknown fields ignored; a field a Policy needs is added there with its Claude Code name), and `hook-answer-codec.ts` encodes a Verdict per event (`encodeAnswer`):

| Event                  | Refusal (exit 2, standard error)   | Standard output, exit 0                                                                                                     |
| ---------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `PreToolUse`           | a deny or a block-stop             | a question as `hookSpecificOutput.permissionDecision: "ask"`; context as `hookSpecificOutput.additionalContext`             |
| `UserPromptSubmit`     | a deny, a block-stop or a question | context as `hookSpecificOutput.additionalContext`; nothing at all when every Policy allows, since stdout enters the context |
| `PostToolUse`          | never                              | an objection as `{"decision":"block","reason":…}`, with context beside it                                                   |
| `Stop`, `SubagentStop` | never                              | an objection as `{"decision":"block","reason":…}`; context is dropped, Claude Code takes none there                         |
| `SessionStart`         | never                              | every part of the Verdict as plain text, which Claude Code adds to the context                                              |

A session start never blocks: `answerHook` turns any failure or defect of a `SessionStart` call, an unreadable payload included, into a notice on standard output and exits 0. A refusal is the failure `HookRefused` (`src/shared/model/hook-failures.ts`), which `Command.run` prints to standard error before the teardown exits with 2.

## A warm hook answers within 200 ms

Claude Code waits for a `PreToolUse` hook before every tool call. Loading Effect unbundled from `node_modules` alone takes about 500 ms, so the bin bundles and minifies it: a warm `PreToolUse` run takes about 130–150 ms. `tests/app/cli.startup.test.ts` runs the bundled bin with a `harness.config.ts` once to warm it, then five times, and fails when the fastest run takes longer than 200 ms.

## A hook fails closed

Claude Code lets a tool call run after any exit code other than 0 and 2, so the process never ends with another code: `failClosedTeardown` turns every failure, defect and interruption into 2, and the hook command appends `|| exit 2` for a crash before the program starts, such as a missing `dist/`. A missing or unknown subcommand or event fails with the command's help, so it blocks too; only the built-in `--help`, `--version` and `--wizard` succeed without answering a hook. A failure the agent should read exposes `[CliError.userMessage]`, which the command line prints once to standard error (`HookInputInvalid` and `HookRefused` in `src/shared/model/hook-failures.ts`). Every other failure and every defect is written to standard error by `withFailureReport` (`src/shared/lib/failure-report.ts`), since `runMain`'s own report goes to standard output, which Claude Code does not show for a hook that blocks. A standard input still open after 5 seconds fails too, so a stuck hook blocks instead of waiting for Claude Code to kill it, which would let the call through.

## The coverage matrix tracks every case of the reference harness

`tooling/coverage-matrix/coverage-matrix.json` gives every `###` entry of `docs/reference-harness/inventory/` a neutral id (`<inventory>/<entry>`) and every leaf of its "Edge cases covered" list one more (`<inventory>/<entry>/<n>`, the n-th leaf). A row names its heading or case by a fingerprint, the first 12 hexadecimal digits of the SHA-256 digest of its text (the case as its path of list items, whitespace collapsed; `tooling/coverage-matrix/inventory-cases.ts`), so the matrix quotes none of the reference harness's text and its names, and a reworded case no longer matches its row. Each row maps to `{ "tests": ["<test file> > <test title>", …] }`, to `{ "waived": "<reason>" }` (a `spec.md` §8 known gap, or out of v1 scope: the §5 recipes, the §6 maintenance commands, P3, P17 and P19, which are #667) or to `{ "planned": <n> }`, the open ticket of spec #643 (#645–#666) that will prove it. A ticket flips its rows from `planned` to the tests that prove them; v1 is done when no row is `planned`. Ids are never renumbered or reused.

`tests/tooling/coverage-matrix/coverage-check.test.ts` fails on an inventory entry or edge case with no id, a row that names none, an id that maps to nothing, a test id whose file does not declare that title (`it(…)`, `it.effect(…)`, `test(…)` with a literal title; a titled `each` table cannot be mapped), a planned issue outside the spec's tickets, and a row still planned on a closed issue. The problems name the inventory text of an unmapped case with its fingerprint. Issue states come from the `IssueStates` service: the unit suite gives it a fixed source, so it needs no network; `npm run coverage:matrix` runs the same check on `IssueStates.layerNoDeps`, which asks `gh api` (signed in, or `GH_TOKEN`) about the repository the `repository` field of `package.json` names, and is the one to run before a ticket closes.

## Extending the kit

- **A subcommand** is one module, `src/app/cli/<name>-command.ts`, added to the list in `src/app/cli/harness-kit-command.ts`; it wires a `features/<slice>/lib/` function and holds no logic of its own. Its tests run the command tree in-process through `tests/helpers/harness-kit-run.ts`.
- **A Policy** is a value of the `Policy` interface added to the list `HookPolicies` provides; a new kind of answer is a case of `DecisionSchema`, merged in `mergeDecisions` and encoded per event in `hook-answer-codec.ts`.
- **A slice** is `src/features/<slice>/` with `model/` (schemas, pure decisions), `lib/` (effects, use cases) and `api/` (processes, files, HTTP), as `studio/package-layout` allows; `src/features/hook/` is the first. What several slices share sits in `src/shared/`.
- **A public module** is named once in the entry of its subpath. An adapter adds its own entry: a source `src/app/<name>-adapter.ts`, a line in `tooling/pack/package-entries.ts` and the export `./<name>` in `package.json`; `tests/tooling/pack/package-entries.test.ts` fails until the manifest and the entries agree.
- **Dependencies** stay on shared workspace packages (`@studio/effect-kit`, `@studio/test-kit`, the config presets), so the package can move out of the repository; the same test fails on a dependency on an app.
