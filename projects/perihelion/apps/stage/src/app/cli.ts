import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { stageCommand } from '#src/app/cli/stage-command.ts';
import { ReferenceBrowser } from '#src/features/reference/api/reference-browser.ts';
import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * Version the command line reports; the workspace is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * `stage <command>`, which the workspace's `unreal:*` and `fmt` scripts run on Node's own type stripping, with no build
 * step: an engine run ends with the engine's own exit code, a missing tool or build with 1 and a message that names the
 * fix.
 */
Command.run(stageCommand, {
  version: VERSION,
}).pipe(Effect.provide(Layer.mergeAll(StageProject.layerNoDeps, ReferenceBrowser.layer, ClangTidy.layerNoDeps).pipe(Layer.provideMerge(NodeServices.layer))), NodeRuntime.runMain());
