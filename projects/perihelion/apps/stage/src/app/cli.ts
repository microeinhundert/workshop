import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { withFailureReport, withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer, References } from 'effect';

import { runStageCommand } from '#src/app/cli/run-stage-command.ts';
import { ReferenceBrowser } from '#src/features/reference/api/reference-browser.ts';
import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * Every log written on standard error, both while the layer is built and while a command runs.
 */
const LOGS_ON_STANDARD_ERROR = Layer.succeed(References.LogToStderr, true);

/**
 * `stage <command>`, which the workspace's `unreal:*` and `fmt` scripts run on Node's own type stripping, with no build
 * step: an engine run ends with the engine's own exit code, a missing tool or build with 1 and a message that names the
 * fix. Standard output holds what a command answers alone, JSON for a program to read included: what it logs goes to
 * standard error, and so does a failure or defect that `Command.run` did not print (`withFailureReport`) and the cause
 * of a layer that could not be built (`withLayerFailureReport`), which `runMain`'s own report would log on standard
 * output.
 */
runStageCommand.pipe(
  withFailureReport,
  Effect.provide(Layer.mergeAll(StageProject.layerNoDeps, ReferenceBrowser.layer, ClangTidy.layerNoDeps).pipe(withLayerFailureReport, Layer.provideMerge(Layer.merge(NodeServices.layer, LOGS_ON_STANDARD_ERROR)))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
  }),
);
