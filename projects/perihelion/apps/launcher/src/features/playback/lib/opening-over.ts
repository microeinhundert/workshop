import { Duration, Effect, Option, pipe, Predicate, Stream } from 'effect';

import type { StageControl } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * How long the Stage has to play no Opening before one is over. The Stage tells what it does a little after it was told
 * to, so just then it may still speak of what it did before.
 */
const SETTLED = Duration.seconds(5);

/**
 * Whether the Stage plays an Opening, or holds one.
 */
const isOpening = (run: StageRun): boolean => {
  return StageRun.guards.Running(run) && Option.isSome(run.openingSecondsLeft);
};

/**
 * Waits until the Opening of a Show that has just been started is over: it has ended, was skipped, or is gone with its
 * Stage. A paused Opening goes on.
 */
export const openingOver = ({ changes }: Pick<StageControl['Service'], 'changes'>) => {
  return pipe(changes, Stream.map(isOpening), Stream.changes, Stream.debounce(SETTLED), Stream.filter(Predicate.not(Predicate.isTruthy)), Stream.runHead, Effect.asVoid);
};
