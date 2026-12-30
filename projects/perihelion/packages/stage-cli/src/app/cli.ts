#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { exitingTeardown, exitProcess, LOGS_ON_STANDARD_ERROR, withFailureReport, withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer, Runtime } from 'effect';

import { withCommandDuration } from '#src/app/cli/command-duration.ts';
import { REFUSALS_ON_STANDARD_ERROR } from '#src/app/cli/refusal-presenter.ts';
import { stageProgram } from '#src/app/cli/stage-program.ts';
import { ClangTidy } from '#src/features/source-lint/api/clang-tidy.ts';
import { HostCapacity } from '#src/shared/api/host-capacity.ts';
import { HostPlatform } from '#src/shared/api/host-platform.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * `stage <command>`, which the `unreal:*` and `fmt` scripts of the stage's workspace run in its folder, on Node's own
 * type stripping, with no build step: an engine run ends with the engine's own exit code, a missing tool or build with
 * 1 and a message that names the fix. Standard output holds what a command answers alone, JSON for a program to read
 * included, or the help asked for. What it logs goes to standard error, and so do an invocation it refuses with the
 * help beside it (`REFUSALS_ON_STANDARD_ERROR`), a failure or defect that `Command.run` did not print
 * (`withFailureReport`), below them how long a command of the engine ran (`withCommandDuration`), and the cause of a
 * layer that could not be built (`withLayerFailureReport`), which `runMain`'s own report would log on standard output.
 * The process ends once both outputs have flushed (`exitingTeardown`), so a slow reader gets a long answer whole.
 */
stageProgram.pipe(
  withFailureReport,
  withCommandDuration,
  Effect.provide(
    Layer.mergeAll(StageProject.layerIn('.'), ClangTidy.layerNoDeps, HostCapacity.layer).pipe(
      Layer.provideMerge(HostPlatform.layer),
      withLayerFailureReport,
      Layer.provideMerge(Layer.mergeAll(NodeServices.layer, LOGS_ON_STANDARD_ERROR, REFUSALS_ON_STANDARD_ERROR)),
    ),
  ),
  NodeRuntime.runMain({
    disableErrorReporting: true,
    teardown: exitingTeardown(Runtime.defaultTeardown, exitProcess),
  }),
);
