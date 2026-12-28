# Test files and helpers

## The suites of a module

- A further suite for the same module, by aspect or to stay within the module limit, is `<module>.<aspect>.test.ts` next to it.
  - A suite that outgrows `max-lines` splits by concern, never by count: move out every case of one behaviour the module has (a flag, an input kind, a failure mode, such as `status-command.deployments.test.ts` for all of `status`'s Deployment cases), named by that concern, never by whichever case came last or by a number (`.part2`, `.more`).
  - The cases that stay are the module's main path, in `<module>.test.ts`. A case that fits no aspect yet stays there, and once one aspect holds several cases they move out together.
  - A test helper that outgrows the limit splits the same way: one module of `tests/helpers/` per kind of fixture or fake it builds, named by that.

## Tests of what is no module

- A test of a TLA+ model's exit codes has no module of its own: it is `<module>.model.test.ts`, the aspect `model` beside the module the model in `tooling/models/` describes, which `house/package-layout` accepts. Do not borrow an unrelated module's name.
- A test of a file that is no module (a stylesheet, a document such as `AGENTS.md`) has no module to mirror and sits in `tests/files/<name>.test.ts`, named after what it checks (`tests/files/built-site.test.ts`), which `house/package-layout` accepts without a source module. Do not hang it on an unrelated module's name.

## Configuration has no test

- No unit tests of the repository's own `package.json`, `turbo.json`, configuration files (`*.config.ts`, such as `release.config.ts`, `vite.config.ts` or `harness.config.ts`, and a `tsconfig.json`) or release workflows (`.github/workflows/*.yml` that run a release): a test that reads one and asserts its fields, or runs a tool over it to assert what it says, restates the file. Test the code that reads such a file instead, over fixtures (config loading, the workspace checks, the pack tooling); actionlint lints the workflows. A package's `imports` map has no alias to its `package.json`, `turbo.json` or a configuration file (`"#package.json": "./package.json"`) that no code imports.
- Where the line falls: a test may run the program that loads such a file, and assert what the program does. A published package's packed tarball installed into another project, its bin run and every entry imported and type-checked there (a `tests/app/cli.packed.test.ts` beside the package); the agent hooks deciding under the repository's `harness.config.ts`; CI covering the root `check`, pinning its actions, restoring saved cache keys and being granted its permissions (`@microeinhundert/repository-checks`'s workflow checks, which read the workflows with `Yaml.parse` and a Schema). What stays out is a test whose subject is the file's own fields: a manifest's `exports` or `files`, a configuration's keys, a release workflow's steps.

## Wording has no test

- A test of a document or a docs page checks what the code decides: that a command, a key or a path it names exists, that its example runs, that a message it quotes is the one the program writes. No test pins the page's own text, a heading, the order of its sections or its style.

## Helpers

- A script that a test spawns as a process of its own is a plain Node file in `tests/fixtures/spawned/<name>.mjs`, where the formatter, lint and the type check reach it, never a string in a helper; a helper runs it by its path (`tests/helpers/bundled-bin-cpu.ts` of the harness kit's package).
- Helpers: `tests/helpers/` modules import each other through `#tests/helpers/<name>.ts`. A helper's own test is `tests/helpers/<name>.test.ts` beside it, which the package-layout rule accepts as mirroring `tests/helpers/<name>.ts`. A helper that knows nothing of the application lives in [`@microeinhundert/test-kit`](../../packages/test-kit/README.md) (`@microeinhundert/test-kit`, `fetch-stub.ts`, `view-waits.ts`, …), whose `src/` modules its lint configuration treats as test code; a double that knows a port of its package (`github-answering.ts`, `scripted-source.ts`) stays in that package's `tests/helpers/`. A helper exports operations named for the intent they serve (`runningLauncher`, `snapshotOf`), keeps Effect-returning helpers as `Effect.fn` or plain Effects, and holds no assertions unless its name says it asserts.
- A shell script of a test (a stand-in program, a `sh -c` command) runs on macOS and on the Linux of CI, whose `sh` is dash and whose tools are GNU's. A script that uses `set -m` runs in `bash`: without a terminal, dash prints a warning and leaves the job in the script's own process group, so a test about a daemon has none and may pass all the same. Ask a tool for its form by a flag instead of relying on its default (`grep -Hrn`, since GNU grep names no file where it reads a single one).
- A test-support module in a package's `src/` (a RuleTester wrapper) fails a test with `assert` from `vite-plus/test`: `no-throw` bars `throw`, `no-detached-effect-run` an Effect run, `declared-dependencies` `@effect/vitest` in `src/` and `no-nodejs-modules` `node:assert`. How it registers tests is a parameter with the Vitest registration as its default, so its own test records the registration (`checked` in `packages/oxlint-config/src/shared/lib/rule-tester.ts`, tested in `tests/shared/lib/rule-tester.checked.test.ts`).
