import { Array, Duration, Effect, Option, pipe, Predicate, Stream } from 'effect';

import type { StageControl } from '#src/features/playback/model/stage-control.ts';
import { StageLimits } from '#src/features/playback/model/stage-limits.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * How long the short waits between those of `StageLimits` take together: before a connection that broke is dialled,
 * between two tries, and until a connected Stage tells what it does.
 */
const SHORT_WAITS = Duration.seconds(3);

/**
 * How long the Stage has to play no Opening before one is over. The Stage tells what it does a little
 * after it was told to, so just then it may still speak of what it did before. Where its answer was
 * lost, it says nothing until it is connected again, or counts as lost: once a question finds that it
 * is gone, and it was dialled for as long as it may be, by a last try that may take its own time.
 */
const settledAfter = Effect.map(StageLimits, ({ answer, check, reconnect }) => {
  return Array.reduce([check, answer, reconnect, answer], SHORT_WAITS, Duration.sum);
});

/**
 * Whether the Stage plays an Opening, or holds one.
 */
const isOpening = (run: StageRun): run is typeof StageRun.cases.Running.Type => {
  return StageRun.guards.Running(run) && Option.isSome(run.openingSecondsLeft);
};

/**
 * Waits until the Opening of a Show that has just been started is over: it has
 * ended, was skipped, or is gone with its Stage. A paused Opening goes on.
 */
export const openingOver = ({ changes }: Pick<StageControl['Service'], 'changes'>) => {
  return Effect.flatMap(settledAfter, (settled) => {
    return pipe(changes, Stream.map(isOpening), Stream.changes, Stream.debounce(settled), Stream.filter(Predicate.not(Predicate.isTruthy)), Stream.runHead, Effect.asVoid);
  });
};
