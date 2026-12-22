import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { exitProcess, LOGS_ON_STANDARD_ERROR, withFailureReport, withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer, Runtime } from 'effect';

import { REFUSALS_ON_STANDARD_ERROR } from '#src/app/cli/refusal-presenter.ts';
import { runStageCommand } from '#src/app/cli/run-stage-command.ts';
import { ReferenceBrowser } from '#src/features/reference/api/reference-browser.ts';
import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * `stage <command>`, which the workspace's `unreal:*` and `fmt` scripts run on Node's own type stripping, with no build
 * step: an engine run ends with the engine's own exit code, a missing tool or build with 1 and a message that names the
 * fix. Standard output holds what a command answers alone, JSON for a program to read included, or the help asked for.
 * What it logs goes to standard error, and so do an invocation it refuses with the help beside it
 * (`REFUSALS_ON_STANDARD_ERROR`), a failure or defect that `Command.run` did not print (`withFailureReport`) and the
 * cause of a layer that could not be built (`withLayerFailureReport`), which `runMain`'s own report would log on
 * standard output. The process ends once standard output has flushed, in place of `runMain`'s own exit, which would cut
 * a long answer off where its reader is slow.
 */
runStageCommand.pipe(
  withFailureReport,
  Effect.provide(Layer.mergeAll(StageProject.layerNoDeps, ReferenceBrowser.layer, ClangTidy.layerNoDeps).pipe(withLayerFailureReport, Layer.provideMerge(Layer.mergeAll(NodeServices.layer, LOGS_ON_STANDARD_ERROR, REFUSALS_ON_STANDARD_ERROR)))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
    teardown: (exit) => {
      Runtime.defaultTeardown(exit, exitProcess);
    },
  }),
);
