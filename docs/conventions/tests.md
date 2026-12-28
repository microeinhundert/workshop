# Tests

## What a test states

- A test states current behaviour, never history. Its name, fixtures, comments and assertions describe what the code does now: no issue number or audit finding as its label, no "no longer", "old" or "fixed" in its name, no case that checks a removed behaviour, module or message is absent, and no model or fixture of a protocol the code has left. A mutant that switches off one part of the current design to show that part is needed is current behaviour and stays, named by what the part prevents. When behaviour changes, the affected tests are rewritten to state the new behaviour, and the reason for the change goes in the commit and the issue.
  - A known bug is asserted as it behaves today, with a comment that says what is wrong and names its issue, never expected to fail with `it.effect.fails` (`house/no-expected-failure`): that logs the failure it expects as an `ERROR` in a run that passes, and holds as long as any part of the case still fails.

## The shape of a case

- Structure: the file's top-level `describe` (or `layer(…)` block) is titled after the module or aspect under test in plain words (`'Deletion copy'`); nested `describe` blocks only group cases that share a setup or a `layer`. Test names state the observable behavior in the third-person present tense (`'reuses the stored result'`). Each case reads arrange, act, assert, with one blank line between the phases.
- Choosing the runner: `it.effect` for every case that runs an Effect (the default `TestClock` and `TestConsole` apply); `it.live` only where real time must pass (component interaction helpers, real I/O); plain `it` only for pure synchronous functions. Input/output tables use `it.each` or `it.effect.each`. Properties use `it.prop` or `it.effect.prop` with `Schema` arbitraries.
- Data: values are built through their schemas and constructors (`Schema.make`, `CaseIdSchema.make`, the model's own factories), and responses and stored records are decoded through their `Schema` before assertions. Recurring fixtures live in one `tests/helpers/` module each; a value used by one suite stays in that suite as a named constant.

## Assertions

- Effect-specific assertions come from `@effect/vitest/utils`.
- Assertions: Chai's `assert` and the `@effect/vitest/utils` helpers for Effect data, and `assertTrue`, which narrows its condition. Assert on whole values with `deepStrictEqual` where the value is the behavior; assert on the relevant part (`include`, a decoded field) where the rest is incidental.
- Type-only cases: a case that checks a type asserts it with `expectTypeOf(value).toEqualTypeOf<Expected>()` (or `expectTypeOf<Input>().not.toExtend<Rejected>()` for a type that must be refused), which `vitest/expect-expect` counts through its `expect*` and `assert*` names (`assertType<T>(value)` too), and the typecheck task verifies. A case whose only check is a `@ts-expect-error` line has no assertion and is reported; write the negative check with `expectTypeOf`, and never a placeholder such as `assert.isTrue(true)`.

## Failures

- Failures: a typed failure is read with `Effect.flip` and asserted as a value, by its `_tag` or with `deepStrictEqual` of `@effect/vitest/utils` against a constructed error (also inside an `Option`, an array or an `Exit`): Chai's deep equality, which `assert.deepStrictEqual` uses, compares an `Error` by its `name`, `message` and `code` only (deep-eql's `Error` case) and passes a constructed error whose other fields (a `fix`, a `files` list) differ, where Node's, which the helper uses, compares them too
  - `house/no-chai-failure-comparison` reports a failure in a deep comparison of Chai, built there or held by a `const` of the file, also inside another value, by its class from a `-failures` module, `PlatformError` or `CliError`; it cannot tell a failure class of another package, nor one the file imports or holds in a `let`.
  - A test runs a command with `commandRuns(command)` of `@microeinhundert/test-kit`, whose text does not change with the terminal's colours (`house/require-plain-command-runs`).
  - A case that runs a program as a process and expects it to refuse asserts the reason it prints beside the exit code, since a program that fails can end with the same one.
  - Where a case already holds the `Exit` (a value kept in a `Ref`, a decoding's `Exit`), it reads the failure with `Exit.findErrorOption(exit)`, which is `Option.none()` for a defect or an interruption, and asserts `Option.map(Exit.findErrorOption(exit), Struct.get('_tag'))` against `Option.some('<Tag>')`.
  - An outcome that may succeed or fail is read with `Effect.result` and `assertSuccess`/`assertFailure`; defects and interruptions with `Effect.exit` and `assertExitFailure`, or `Cause.hasDies`/`Cause.hasInterruptsOnly` of its cause.
  - `Exit.isFailure(exit)` alone holds for a defect or an interruption as well as for a typed failure, so `house/no-exit-failure-assertion` reports it as the whole value an assertion checks, also passed point-free to `Array.every` or `Array.some`. The tag `Failure` and `Exit.isSuccess` asserted false say the same and are reported too. So are `Result.isFailure`, `Schema.isSchemaError` and the tag `ShowHelp` alone, since any refusal passes them: assert what the refusal says. A test that goes on to assert the value's `cause`, `failure`, `message` or `errors`, or what `Exit.findErrorOption` or `Result.getFailure` reads from it, may narrow it so first; printing or dropping them asserts nothing. A kind compared with what a table row expects (`row.fails`) is not reported.
