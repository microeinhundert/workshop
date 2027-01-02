import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { STAGE_FUNCTIONS } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Result } from 'effect';

import { requireHeardInOpening } from '#src/features/sitting/model/programming-requests.ts';
import { CaptureRequestsRefused } from '#src/features/sitting/model/sitting-failures.ts';

/**
 * The functions of the stage that act in the Opening as in the Show, or change nothing of the picture.
 */
const HEARD_IN_OPENING = ['LoadShow', 'LoadTrack', 'UnloadTrack', 'StartShow', 'SkipOpening', 'SetTransport', 'NextAct', 'SetView', 'SetFlashes', 'GetState', 'GetFlashesLeftOut', 'GetApi'];

/**
 * The names of every function of the stage.
 */
const EVERY_FUNCTION = Array.map(STAGE_FUNCTIONS, ({ name }) => {
  return name;
});

/**
 * Requests that call the functions, in their order.
 */
const requestsOf = (functionNames: readonly string[]) => {
  return Array.map(functionNames, (functionName) => {
    return {
      functionName,
    };
  });
};

describe('Requests in the Opening', () => {
  it('are refused where they program the stage, each function named once', () => {
    assertFailure(
      requireHeardInOpening(requestsOf(['SetView', 'SetFixtures', 'SetShow', 'SetFixtures'])),
      CaptureRequestsRefused.make({
        message: 'The Opening plays without what a request programs, so SetFixtures and SetShow would not show in the picture: leave out the --request, or take a moment of the Show with --time in place of --opening.',
      }),
    );
  });

  it('are sent where the Opening follows them', () => {
    assertSuccess(requireHeardInOpening(requestsOf(HEARD_IN_OPENING)), undefined);
  });

  it('are refused for every other function the stage has', () => {
    const refused = Array.filter(EVERY_FUNCTION, (functionName) => {
      return Result.isFailure(requireHeardInOpening(requestsOf([functionName])));
    });

    assert.sameMembers([...refused, ...HEARD_IN_OPENING], EVERY_FUNCTION);
  });
});
