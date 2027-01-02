import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { missingAt } from '@microeinhundert/test-kit';
import { Array, Effect, Option, String } from 'effect';

import type { StageRemote } from '#src/shared/api/stage-remote.ts';
import { RemoteAnswerUnreadable, RemoteCallRefused, RemoteCommandRefused } from '#src/shared/model/remote-control-failures.ts';
import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { againstRemote, STAGE } from '#tests/helpers/scripted-stage.ts';
import { FIRST_PALETTE, FIRST_SCREEN_PRESETS, SESSION_DRAWINGS, SESSION_SCREENS, SESSION_SHOW, SESSION_TRACK, sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';

/**
 * Calls `NextAct`, keeping how it ended.
 */
const nextActResult = (stageRemote: StageRemote['Service']) => {
  return Effect.result(stageRemote.nextAct);
};

describe('Stage remote reads', () => {
  it.effect('reads the stage’s state from the return value of GetState, as the documented session answered it', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;

      const { requests, result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.state;
        },
        () => {
          return answered(200, session.firstState);
        },
      );

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('GetState', {})]);
      assert.deepStrictEqual(result, {
        act: 0,
        areFlashesSoftened: false,
        areScreensHeldBack: false,
        beat: 10.942307518323263,
        colorPresets: FIRST_PALETTE,
        controlSource: 'playback',
        fixturesSource: 'playback',
        flashesHeldBack: 0,
        flashesLeftOut: 0,
        flashForecast: 'none-held-back',
        headsWithoutImage: 0,
        isFlashWarningGiven: true,
        isLookingOverScore: false,
        isPlaying: true,
        lasersSource: 'playback',
        lengthSeconds: 90,
        mostFlashesASecond: 3,
        mostFlashesInFiveSeconds: 11,
        openingSecondsLeft: 0,
        phase: 'show',
        pitch: 0,
        pixelLinesSource: 'playback',
        rate: 1,
        screenDrawings: SESSION_DRAWINGS,
        screenPresets: FIRST_SCREEN_PRESETS,
        screens: SESSION_SCREENS,
        screensSource: 'playback',
        seconds: 5.129206649214029,
        show: SESSION_SHOW,
        showLengthSeconds: 90,
        showSeconds: 5.129206649214029,
        showSource: 'playback',
        strobesSource: 'playback',
        tempo: 128,
        track: SESSION_TRACK,
        trussesSource: 'playback',
        view: 'floor',
        yaw: 0,
        zoom: 1,
      });
    });
  });

  it.effect('fails with RemoteAnswerUnreadable where the state is of another shape', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(
        (stageRemote) => {
          return Effect.result(stageRemote.state);
        },
        () => {
          return answered(200, {
            ReturnValue: {
              View: 'Balcony',
            },
          });
        },
      );

      assertFailure(
        result,
        RemoteAnswerUnreadable.make({
          message: String.concat('Remote Control answered GetState with a body the client cannot read: ', missingAt(['ReturnValue', 'Act'])),
        }),
      );
    });
  });

  it.effect('fails with RemoteCallRefused carrying the status and Remote Control’s reason', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(
        (stageRemote) => {
          return Effect.result(stageRemote.nextAct);
        },
        () => {
          return answered(400, {
            errorMessage: 'Object could not be resolved.',
          });
        },
      );

      assertFailure(
        result,
        RemoteCallRefused.make({
          message: 'Remote Control refused NextAct with 400: Object could not be resolved.',
          status: 400,
        }),
      );
    });
  });

  it.effect('fails with RemoteCommandRefused naming the field the stage’s guard gives as its own key where it refuses a field of the command with 403, as the documented session refused one', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;

      const { result } = yield* againstRemote(
        (stageRemote) => {
          return Effect.result(stageRemote.nextAct);
        },
        () => {
          return answered(403, session.fixtureIndexRefused);
        },
      );

      assertFailure(
        result,
        RemoteCommandRefused.make({
          field: 'Command.Fixtures[1].Index',
          message: 'The stage refused this NextAct: Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.',
        }),
      );
    });
  });

  it.effect('takes the field from its key alone, never from the reason’s words: a 403 without the key, as the stage answered before it wrote the key, refuses no field', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(nextActResult, () => {
        return answered(403, {
          errorMessage: 'Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.',
        });
      });

      const reworded = yield* againstRemote(nextActResult, () => {
        return answered(403, {
          errorMessage: 'The head Command.Fixtures[1].Index is past the last.',
          field: 'Command.Fixtures[1].Index',
        });
      });

      assertFailure(
        result,
        RemoteCallRefused.make({
          message: 'Remote Control refused NextAct with 403: Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.',
          status: 403,
        }),
      );
      assertFailure(
        reworded.result,
        RemoteCommandRefused.make({
          field: 'Command.Fixtures[1].Index',
          message: 'The stage refused this NextAct: The head Command.Fixtures[1].Index is past the last.',
        }),
      );
    });
  });

  it.effect('fails with RemoteCallRefused where a field comes with another status than 403, which only the guard answers', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(nextActResult, () => {
        return answered(400, {
          errorMessage: 'Command.Seconds is out of range.',
          field: 'Command.Seconds',
        });
      });

      assertFailure(
        result,
        RemoteCallRefused.make({
          message: 'Remote Control refused NextAct with 400: Command.Seconds is out of range.',
          status: 400,
        }),
      );
    });
  });

  it.effect('fails with RemoteCallRefused where the guard refuses with 403 for a reason other than a field, as the documented session refused a function and a read', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;

      const destroy = yield* againstRemote(nextActResult, () => {
        return answered(403, session.functionRefused);
      });

      const hidden = yield* againstRemote(nextActResult, () => {
        return answered(403, session.propertyRefused);
      });

      assertFailure(
        destroy.result,
        RemoteCallRefused.make({
          message: `Remote Control refused NextAct with 403: K2_DestroyActor on ${STAGE} is not a function of the stage actor; only the stage actor's own functions are called.`,
          status: 403,
        }),
      );
      assertFailure(
        hidden.result,
        RemoteCallRefused.make({
          message: `Remote Control refused NextAct with 403: bHidden of ${STAGE} is not the stage's state: only the stage actor's Seconds, View and ControlSource are read.`,
          status: 403,
        }),
      );
    });
  });

  it.effect('names no reason where a refusal gives none', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(
        (stageRemote) => {
          return Effect.result(stageRemote.nextAct);
        },
        () => {
          return answered(500);
        },
      );

      assertFailure(
        result,
        RemoteCallRefused.make({
          message: 'Remote Control refused NextAct with 500: no reason given',
          status: 500,
        }),
      );
    });
  });

  it.effect('reads the routes Remote Control serves from its info', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.info;
        },
        () => {
          return answered(200, {
            ActivePreset: {
              Name: 'None',
            },
            HttpRoutes: [{ Description: 'Get information about the API.', Path: '/remote/info', Verb: 'GET' }],
            IsPackaged: false,
          });
        },
      );

      assert.deepStrictEqual(
        Array.map(requests, (request) => {
          return [request.verb, request.route, Option.isNone(request.body)];
        }),
        [['GET', '/remote/info', true]],
      );
      assert.deepStrictEqual(result, {
        routes: [{ description: 'Get information about the API.', path: '/remote/info', verb: 'GET' }],
      });
    });
  });
});
