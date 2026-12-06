---
name: harness-kit-effect
description: Where harness-kit applies the repository's Effect 4 playbook (the `effect` skill) - its command line's failure report and exit, the hook teardown, the debug log, the staged build, the test helpers that run a hook or the bundled bin, and its I/O adapters. Use when writing, reviewing or refactoring harness-kit's code (`projects/harness-kit/packages/harness-kit`, its shell parser and its docs contribution), after reading the `effect` skill, to find the existing exemplar to follow.
---

# harness-kit's Effect exemplars

The rules are the repository's `effect` playbook; this skill names where harness-kit already follows each, so a change copies the nearest one. Paths are relative to the repository root; the kit is `projects/harness-kit/packages/harness-kit`.

## The command line

- **Failures**: tagged failure classes in failures modules, such as `HookRefused` in `projects/harness-kit/packages/harness-kit/src/shared/model/hook-failures.ts` and `CommandExited` in `projects/harness-kit/packages/harness-kit/src/shared/model/command-failures.ts`, which ends the process with its child's exit code.
- **Reporting**: `withFailureReport` in `projects/harness-kit/packages/harness-kit/src/shared/lib/failure-report.ts` writes the cause no one reported yet with `Effect.tapCause` and `Console.error(Cause.pretty(cause))`; its writer of a user message loads from a chunk, and `Effect.catchDefect` writes the message plainly where that chunk cannot load, so a hook never blocks in silence. harness-kit is the exception to the default formatter: its command line installs `cliFormatter` (`projects/harness-kit/packages/harness-kit/src/shared/lib/cli-formatter.ts`).
- **Exit**: `projects/harness-kit/packages/harness-kit/src/app/cli.ts` runs the program with `exitingTeardown(failClosedTeardown, exitProcess)` (`failClosedTeardown` in `projects/harness-kit/packages/harness-kit/src/shared/lib/fail-closed-teardown.ts`); `exitProcess` is in `projects/harness-kit/packages/harness-kit/src/app/process-exit.ts`. A hook fails closed: every failure, defect and interruption ends with code 2.
- **Session start**: `sessionStartRule` in `projects/harness-kit/packages/harness-kit/src/features/session/lib/session-start-check.ts` turns any failure into a notice and exit 0.
- **Logging**: `withDebugLog` in `projects/harness-kit/packages/harness-kit/src/features/hook/lib/debug-log.ts` provides the debug log's logger layer for one hook call; `withBuildDebug` in `projects/harness-kit/packages/harness-kit/tooling/pack/build-debug.ts` lowers one program's log level (`References.MinimumLogLevel`) under the same switch, `debugEnabled` of `src/shared/lib/debug-switch.ts`.

## I/O adapters

- The child processes, the git directory and the file system are reached through `api/` segments, as in `projects/harness-kit/packages/harness-kit/src/features/worktree/api/` and `projects/harness-kit/packages/harness-kit/src/features/codegraph/api/`.

## Resources around a wait

- **A held resource around a wait**: the build lock, `buildLock` in `projects/harness-kit/packages/harness-kit/tooling/pack/build-lock.ts`: `Effect.acquireRelease` holds only the atomic creation of the lock (the owner record written into a folder of its own, renamed to `dist.lock`; uninterruptible, so no lock leaks), and the retry, the stale take-over and the timeout wrap the scoped resource, so a run that waits is interrupted at once, and so is a build that waits to adopt its parent's lock (`guardedPolling` repeats the single try of the guard outside its bracket; the in-acquire loop of `guardedAwait` serves only the release, a finalizer that no timeout interrupts, which logs a warning where the guard was never free). The guard is a folder created like the lock, with an owner record, broken only once its holder is gone and released only by the token it names; a take-over removes a lock only under it (`build-lock-guard.ts`). Taking and breaking the guard run under `underSocketMutex` (`build-lock-socket.ts`, an abstract socket the system releases when its holder dies; a refused bind falls back to the folder protocol alone, with a `build_lock_socket_unavailable` warning, or a debug line where the system binds no abstract name, `EINVAL` on macOS).
- **A swap under running readers**: `buildInStaging` in `projects/harness-kit/packages/harness-kit/tooling/pack/staged-build.ts` builds into a staging folder, retires the chunks the new build drops into `dist.retired/` (`retireChunks`, kept for `RETIREMENT`, the expired ones dropped first) and only then swaps the bundle in, the swap alone uninterruptible; a hook that started on the old bundle loads a retired chunk through `retiredChunkLoading` in `projects/harness-kit/packages/harness-kit/src/app/bundle-resolution.ts`.

## Tests

- **A hook run**: `runHook` in `projects/harness-kit/packages/harness-kit/src/features/testing/lib/hook-run.ts`, scoped by `Effect.fn`'s `Effect.scoped` step; `projects/harness-kit/packages/harness-kit/tests/helpers/harness-kit-run.ts` runs the command line in-process.
- **The bundled bin**: `projects/harness-kit/packages/harness-kit/tests/app/cli.exit.test.ts` runs the bin with a configuration that keeps a timer, under the test's own timeout (a nested `it.layer` does not take the option); `runBundledBinWithBrokenStdin` in `projects/harness-kit/packages/harness-kit/tests/helpers/bundled-bin.ts` starts it with a broken standard input. `projects/harness-kit/packages/harness-kit/tests/app/cli.swapped-bundle.test.ts` runs a copy of the bundle (`copiedBundle`), holds the hook in its configuration until the test has rebuilt the copy under it, and waits for the real process under `TestClock.withLive`; `cli.unloadable-report.test.ts` beside it runs a copy that lost a chunk. The command tree is tested with `Command.runWith(command, { version })`.
- **Stand-ins**: adapters are swapped by layers, as `Layer.succeed(Tracker)` in `projects/harness-kit/packages/harness-kit/tests/features/config/lib/policy-source.adapters.test.ts`; a forge that never answers is `hangingForge` of `projects/harness-kit/packages/harness-kit/tests/helpers/stand-in-forge.ts`.
- **Typed empties**: `const NO_POLICIES: readonly Policy[] = []` in `projects/harness-kit/packages/harness-kit/tests/features/config/lib/broken-config-policy.test.ts`.
- **JSON Schema annotations**: `projects/harness-kit/packages/harness-kit/tests/tooling/reference/reference-model.descriptions.test.ts` pins where a `description`, `title` or `examples` annotation survives into the JSON Schema the reference pages are generated from.
