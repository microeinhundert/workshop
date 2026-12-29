# Tests

## What a test states

- A test states current behaviour, never history: no issue number as its label, no "no longer", "old" or "fixed" in its name, no case that checks a removed behaviour is absent. When behaviour changes, the affected tests are rewritten, and the reason goes in the commit and the issue. A mutant that switches off one part of the design to show that part is needed is current behaviour, named by what the part prevents.
  - A known bug is asserted as it behaves today, with a comment that says what is wrong and names its issue, never expected to fail (`house/no-expected-failure`).

## The shape of a case

- The file's top-level `describe` (or `layer(…)` block) is titled after the module or aspect under test in plain words (`'Deletion copy'`); nested ones only group cases that share a setup. A test's name states the observable behaviour in the third-person present tense (`'reuses the stored result'`), so the suite reads as the module's documentation. Each case reads arrange, act, assert, with one blank line between the phases.
- `it.effect` for every case that runs an Effect; `it.live` only where real time must pass; plain `it` only for pure synchronous functions. Tables use `it.each` or `it.effect.each`, properties `it.prop` or `it.effect.prop` with `Schema` arbitraries.
- Values are built through their schemas and constructors, and responses and stored records are decoded through their `Schema` before assertions. Recurring fixtures live in one `tests/helpers/` module each.

## Assertions

- Chai's `assert`, and `@effect/vitest/utils` for Effect data. Assert on whole values with `deepStrictEqual` where the value is the behaviour, and on the relevant part where the rest is incidental.
- A case that checks a type asserts it with `expectTypeOf(value).toEqualTypeOf<Expected>()`, or `.not.toExtend<Rejected>()` for a type that must be refused. A `@ts-expect-error` line alone is no assertion.

## Failures

- A typed failure is read with `Effect.flip` and asserted as a value, by its `_tag` or with `deepStrictEqual` of `@effect/vitest/utils` against a constructed error. Chai's deep equality compares an `Error` by its `name`, `message` and `code` only, and passes one whose other fields differ. `house/no-chai-failure-comparison` cannot see a failure class of another package, nor one the file imports or holds in a `let`.
  - A test runs a command with `commandRuns(command)` of `@microeinhundert/test-kit`, whose text does not change with the terminal's colours.
  - A case that runs a program as a process and expects it to refuse asserts the reason it prints beside the exit code, since a program that fails can end with the same one.
  - Where a case already holds the `Exit`, it asserts `Option.map(Exit.findErrorOption(exit), Struct.get('_tag'))`, which is `Option.none()` for a defect or an interruption.
  - An outcome that may succeed or fail is read with `Effect.result` and `assertSuccess`/`assertFailure`; defects and interruptions with `Effect.exit` and `assertExitFailure`, or `Cause.hasDies`/`Cause.hasInterruptsOnly` of its cause.
  - "It failed" is no assertion (`Exit.isFailure`, `Result.isFailure`, the tag `ShowHelp`), since any refusal passes it: assert what the refusal says (`house/no-exit-failure-assertion`).
