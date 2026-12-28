import { OPENING_LENGTH, type ShowStart } from '@microeinhundert/perihelion-remote-control';
import { Duration, Function, Number, Option } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * How much of an Opening still plays once it is skipped, as on the Stage.
 */
const SKIPPED_REST = Duration.millis(900);

/**
 * A Stage that plays the Show from its beginning, its warning answered, with the Opening before it or without.
 */
export const startedRun = ({ hasOpening }: ShowStart): StageRun => {
  return StageRun.cases.Running.make({
    isFlashWarningGiven: true,
    isPlaying: true,
    openingSecondsLeft: Option.liftPredicate(Duration.toSeconds(OPENING_LENGTH), Function.constant(hasOpening)),
    seconds: 0,
  });
};

/**
 * What a running Stage does once it is told to skip its Opening, none where it plays none.
 */
export const skippedRun = (run: StageRun): Option.Option<StageRun> => {
  if (!StageRun.guards.Running(run) || Option.isNone(run.openingSecondsLeft)) {
    return Option.none();
  }

  return Option.some(
    StageRun.cases.Running.make({
      ...run,
      openingSecondsLeft: Option.some(Number.min(run.openingSecondsLeft.value, Duration.toSeconds(SKIPPED_REST))),
    }),
  );
};

/**
 * What is left of an Opening after so many seconds of it, none once the Show has begun.
 */
export const openingAfter = (left: Option.Option<number>, seconds: number): Option.Option<number> => {
  return left.pipe(Option.map(Number.subtract(seconds)), Option.filter(Number.isGreaterThan(0)));
};
