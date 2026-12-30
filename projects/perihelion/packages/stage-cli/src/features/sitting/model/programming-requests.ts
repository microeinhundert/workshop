import { Array, Option, pipe, Predicate, Result, type Schema } from 'effect';

import { CaptureRequestsRefused } from '#src/features/sitting/model/sitting-failures.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * The functions of the stage that program it, by what is held in the Programmer or what that follows: the
 * Opening plays without them, and what they set holds from the Show's first beat on (`FProgrammer::StateAt`).
 */
const PROGRAMMING_FUNCTIONS: readonly string[] = [
  'SetShow',
  'SetFixtures',
  'SetTrusses',
  'SetLasers',
  'SetStrobes',
  'SetPixelLines',
  'SetColorPresets',
  'RemoveColorPresets',
  'SetScreens',
  'SetScreenPresets',
  'RemoveScreenPresets',
  'SetScreenDrawings',
  'RemoveScreenDrawings',
  'Release',
];

/**
 * The function of the stage a request calls, where it programs the stage.
 */
const programmingOf = ({ functionName }: Schema.JsonObject) => {
  return pipe(
    Option.liftPredicate(functionName, Predicate.isString),
    Option.filter((name) => {
      return Array.contains(PROGRAMMING_FUNCTIONS, name);
    }),
  );
};

/**
 * Checks that a picture of the Opening is sent nothing that programs the stage. Fails with `CaptureRequestsRefused`,
 * naming the functions, since the picture would look as if they had been tried and changed nothing.
 */
export const requireHeardInOpening = (requests: readonly Schema.JsonObject[]): Result.Result<void, CaptureRequestsRefused> => {
  const programming = pipe(requests, Array.map(programmingOf), Array.getSomes, Array.dedupe);

  if (Array.isReadonlyArrayNonEmpty(programming)) {
    return Result.fail(
      CaptureRequestsRefused.make({
        message: `The Opening plays without what a request programs, so ${spokenList(programming)} would not show in the picture: leave out the --request, or take a moment of the Show with --time in place of --opening.`,
      }),
    );
  }

  return Result.void;
};
