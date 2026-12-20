import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { resolutionFlag } from '#src/app/cli/resolution-flag.ts';
import { runEngine } from '#src/shared/api/engine-process.ts';
import { gameRun } from '#src/shared/lib/engine-runs.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * `game`: runs the stage as a game in a window, with the Remote Control servers up.
 */
export const gameCommand = Command.make(
  'game',
  {
    resolution: resolutionFlag,
  },
  ({ resolution }) => {
    return Effect.gen(function* () {
      const { engine, stage } = yield* builtStage;

      yield* runEngine(gameRun(engine, stage, resolution));
    });
  },
).pipe(Command.withDescription('Run the stage as a game in a window, with the Remote Control servers on 127.0.0.1 (HTTP 30010, WebSocket 30020)'));
