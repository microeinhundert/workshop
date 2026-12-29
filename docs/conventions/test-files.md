# Test files and helpers

## The suites of a module

- A further suite for the same module, by aspect or to stay within `max-lines`, is `<module>.<aspect>.test.ts` next to it. It splits by concern, never by count: every case of one behaviour the module has (a flag, an input kind, a failure mode) moves out together, named by that concern. The cases that stay are the module's main path. A test helper splits the same way, by the kind of fixture it builds.

## Tests of what is no module

- A test of a TLA+ model's exit codes is `<module>.model.test.ts`, beside the module the model describes.
- A test of a file that is no module (a stylesheet, a document) is `tests/files/<name>.test.ts`, named after what it checks. Do not hang either on an unrelated module's name.

## Configuration has no test

- No unit tests of the repository's own manifests, `turbo.json`, configuration files or release workflows: a test that asserts their fields restates the file. Test the code that reads such a file instead, over fixtures.
- Where the line falls: a test may run the program that loads such a file, and assert what the program does (a packed tarball installed into another project, the agent hooks deciding under the repository's `harness.config.ts`, the workflow checks of `@microeinhundert/repository-checks`).

## Wording has no test

- A test of a document or a docs page checks what the code decides: that a command, a key or a path it names exists, that its example runs, that a message it quotes is the one the program writes. No test pins the page's own text, a heading, the order of its sections or its style.

## Helpers

- A script that a test spawns as a process of its own is a plain Node file in `tests/fixtures/spawned/<name>.mjs`, never a string in a helper.
- A helper that knows nothing of the application lives in [`@microeinhundert/test-kit`](../../packages/test-kit/README.md); a double that knows a port of its package stays in that package's `tests/helpers/`, imported through `#tests/helpers/<name>.ts`. A helper exports operations named for the intent they serve and holds no assertions unless its name says it asserts.
- A shell script of a test runs on macOS and on the Linux of CI, whose `sh` is dash and whose tools are GNU's. One that uses `set -m` runs in `bash`: without a terminal, dash leaves the job in the script's own process group, so a test about a daemon has none and may pass all the same. Ask a tool for its form by a flag instead of relying on its default (`grep -Hrn`).
- A test-support module in a package's `src/` fails a test with `assert` from `vite-plus/test`, the one form lint allows there. How it registers tests is a parameter with the Vitest registration as its default, so its own test records the registration (`packages/oxlint-config/src/shared/lib/rule-tester.ts`).
