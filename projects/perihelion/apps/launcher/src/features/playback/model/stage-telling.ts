import type { StageState } from '@microeinhundert/perihelion-remote-control';
import { Boolean, Duration, Function, Number, Option } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * How far a playing Show or Opening moves before its moment is told again: often enough
 * for a clock that shows seconds, and well under the ten times a second the Stage pushes.
 */
const TOLD_STEP = Duration.millis(250);

/**
 * What a running Stage does.
 */
type Running = typeof StageRun.cases.Running.Type;

/**
 * What a running Stage does, by the state it reports.
 */
export const runningOf = ({ isFlashWarningGiven, isPlaying, openingSecondsLeft, phase, seconds }: StageState): Running => {
  return StageRun.cases.Running.make({
    isFlashWarningGiven,
    isPlaying,
    openingSecondsLeft: Option.liftPredicate(openingSecondsLeft, () => {
      return phase === 'opening';
    }),
    seconds,
  });
};

/**
 * Where the Stage is, in seconds from the Show's first beat: before it while the Opening plays.
 */
export const placeOf = ({ openingSecondsLeft, seconds }: Running): number => {
  return Option.match(openingSecondsLeft, {
    onNone: Function.constant(seconds),
    onSome: Number.multiply(-1),
  });
};

/**
 * Whether a Stage does the same as before, but for the moment it is at: plays
 * or holds, before the warning is answered or after, the Opening or the Show.
 */
const isAlike = (next: Running, told: Running): boolean => {
  return Boolean.every([next.isPlaying === told.isPlaying, next.isFlashWarningGiven === told.isFlashWarningGiven, Option.isSome(next.openingSecondsLeft) === Option.isSome(told.openingSecondsLeft)]);
};

/**
 * Whether a change says nothing beyond what was told last: the Show or its Opening plays on as it did, by less than a
 * clock shows. A jump back, a Show that stops and any move of a held Show are always told.
 */
export const isToldAlready = (next: Running, told: Running) => {
  const moved = placeOf(next) - placeOf(told);

  return Boolean.every([next.isPlaying, isAlike(next, told), moved >= 0, moved < Duration.toSeconds(TOLD_STEP)]);
};
