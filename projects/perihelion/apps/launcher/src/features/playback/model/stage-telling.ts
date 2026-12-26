import type { StageState } from '@microeinhundert/perihelion-remote-control';
import { Boolean, Duration } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * How far on the Score a playing Show moves before its moment is told again: often enough for a clock that shows
 * seconds, and well under the ten times a second the Stage pushes.
 */
const TOLD_STEP = Duration.millis(250);

/**
 * What a running Stage does.
 */
type Running = typeof StageRun.cases.Running.Type;

/**
 * What a running Stage does, by the state it reports.
 */
export const runningOf = ({ isFlashWarningGiven, isPlaying, seconds }: StageState): Running => {
  return StageRun.cases.Running.make({
    isFlashWarningGiven,
    isPlaying,
    seconds,
  });
};

/**
 * Whether a change says nothing beyond what was told last: the Show plays on as it did, by less than a clock shows. A
 * jump back, a Show that stops and any move of a held Show are always told.
 */
export const isToldAlready = (next: Running, told: Running) => {
  const moved = next.seconds - told.seconds;

  return Boolean.every([next.isPlaying, told.isPlaying, next.isFlashWarningGiven === told.isFlashWarningGiven, moved >= 0, moved < Duration.toSeconds(TOLD_STEP)]);
};
