import { Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { resolutionFlag } from '#src/app/cli/resolution-flag.ts';
import { runAttended } from '#src/features/engine-runs/api/engine-process.ts';
import { gameRun } from '#src/features/engine-runs/model/engine-runs.ts';
import type { Resolution } from '#src/features/placement/model/resolution.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * The flags of `game`.
 */
interface GameFlags {
  readonly isWarned: boolean;
  readonly resolution: Resolution;
}

/**
 * Runs the built stage as a game in a window of the resolution asked.
 */
const game = Effect.fn('game')(function* (flags: GameFlags) {
  const { engine, stage } = yield* builtStage;

  yield* runAttended(gameRun(engine, stage, flags));
});

/**
 * `game`: runs the stage as a game in a window, with the Remote Control servers up.
 */
export const gameCommand = Command.make(
  'game',
  {
    isWarned: Flag.Boolean('warned').pipe(Flag.withDefault(false), Flag.withDescription('Start the show without the flash warning, where whoever watches has been warned already; until the warning is answered the show waits')),
    resolution: resolutionFlag,
  },
  game,
).pipe(Command.withDescription('Run the stage as a game in a window, with the Remote Control servers on 127.0.0.1 (HTTP 30010, WebSocket 30020)'));
