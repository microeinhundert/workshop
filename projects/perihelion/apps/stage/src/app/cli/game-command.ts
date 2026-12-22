import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { resolutionFlag } from '#src/app/cli/resolution-flag.ts';
import { runEngineInTurn } from '#src/shared/api/engine-line.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { gameRun } from '#src/shared/model/engine-runs.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * The flags of `game`.
 */
interface GameFlags {
  readonly resolution: Resolution;
}

/**
 * Runs the built stage as a game in a window of the resolution asked.
 */
const game = Effect.fn('game')(function* ({ resolution }: GameFlags) {
  const { engine, stage } = yield* builtStage;

  yield* runEngineInTurn(gameRun(engine, stage, resolution));
});

/**
 * `game`: runs the stage as a game in a window, with the Remote Control servers up.
 */
export const gameCommand = Command.make(
  'game',
  {
    resolution: resolutionFlag,
  },
  game,
).pipe(Command.withDescription('Run the stage as a game in a window, with the Remote Control servers on 127.0.0.1 (HTTP 30010, WebSocket 30020)'));
