import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Layer, References } from 'effect';

import { runStageCommand } from '#src/app/cli/run-stage-command.ts';
import { ReferenceBrowser } from '#src/features/reference/api/reference-browser.ts';
import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * `stage <command>`, which the workspace's `unreal:*` and `fmt` scripts run on Node's own type stripping, with no build
 * step: an engine run ends with the engine's own exit code, a missing tool or build with 1 and a message that names the
 * fix. What it logs goes to standard error, since standard output holds what a command answers, JSON for a program to
 * read included.
 */
runStageCommand.pipe(Effect.provideService(References.LogToStderr, true), Effect.provide(Layer.mergeAll(StageProject.layerNoDeps, ReferenceBrowser.layer, ClangTidy.layerNoDeps).pipe(Layer.provideMerge(NodeServices.layer))), NodeRuntime.runMain());
