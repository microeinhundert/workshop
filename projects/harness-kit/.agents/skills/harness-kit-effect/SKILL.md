---
name: harness-kit-effect
description: Where harness-kit applies the repository's Effect 4 playbook (the `effect` skill) - its command line's failure report and exit, the hook teardown, the debug log, the staged build, the test helpers that run a hook or the bundled bin, and its I/O adapters. Use when writing, reviewing or refactoring harness-kit's code (`projects/harness-kit/packages/harness-kit`, its shell parser and its docs contribution), after reading the `effect` skill, to find the existing exemplar to follow.
---

# harness-kit's Effect exemplars

The module to copy for each job. Its JSDoc holds the reasons. Paths are relative to `projects/harness-kit/packages/harness-kit`.

- **The program and its exit code**: `packages/harness-kit/src/app/cli.ts`. A hook fails closed: any failure, defect or interruption ends with 2.
- **A report on standard error**: `packages/harness-kit/src/shared/lib/failure-report.ts`. Its writer loads from a chunk, and the message is written plainly where that chunk is missing, so that a hook never blocks in silence. The kit's own formatter (`packages/harness-kit/src/shared/lib/cli-formatter.ts`) takes the place of the default one.
- **A check that must never block**: `packages/harness-kit/src/features/session/lib/session-start-check.ts`.
- **The debug log**: `packages/harness-kit/src/features/hook/lib/debug-log.ts`, and `packages/harness-kit/tooling/pack/build-debug.ts` for a build step.
- **An adapter of a process or the file system**: the `api/` segments of `src/features/worktree/` and `src/features/codegraph/`.
- **A swap under running readers**: `packages/harness-kit/tooling/pack/staged-build.ts`, `packages/harness-kit/tooling/pack/build-files.ts` and `packages/harness-kit/src/app/bundle-resolution.ts`. The bin's compile cache lies outside `dist/`, so no reader of `dist/` needs an exception for it.
- **A hook run in a test**: `packages/harness-kit/src/features/testing/lib/hook-run.ts`; the command line in-process, `packages/harness-kit/tests/helpers/harness-kit-run.ts`.
- **The bundled bin in a test**: `packages/harness-kit/tests/helpers/bundled-bin.ts`, `packages/harness-kit/tests/app/cli.exit.test.ts` (a configuration that keeps a timer) and `packages/harness-kit/tests/app/cli.swapped-bundle.test.ts` (a rebuild under a running hook).
- **A scripted forge**: `packages/harness-kit/tests/helpers/scripted-gh.ts`, and `packages/harness-kit/tests/helpers/stand-in-forge.ts` for one that never answers.
- **An interruption during a pause**: `packages/harness-kit/tests/helpers/codegraph-build-interruption.ts`.

One convention no rule checks: a best-effort step's warning annotates the failure it swallowed as `problem`, with the value of `causeProblem(error)` or the failure's own reason in prose, never as `failure`, `cause`, `reason` or `error`, so that one query of the debug log finds why a step failed.
