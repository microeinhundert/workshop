import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Predicate } from 'effect';

import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { accepted, againstRemote, STAGE } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * Whether a request reads a property.
 */
const isRead = (body: Option.Option<unknown>) => {
  return Option.exists(body, (value) => {
    return Predicate.hasProperty(value, 'access') && value.access === 'READ_ACCESS';
  });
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
        beat: 6.652388182219608,
        controlSource: 'playback',
        fixturesSource: 'playback',
        isPlaying: true,
        lasersSource: 'playback',
        pitch: 0,
        rate: 1,
        seconds: 3.118306960415441,
        showSource: 'playback',
        tempo: 128,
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
          return Effect.flip(stageRemote.state);
        },
        () => {
          return answered(200, {
            ReturnValue: {
              View: 'Balcony',
            },
          });
        },
      );

      assert.strictEqual(result._tag, 'RemoteAnswerUnreadable');
    });
  });

  it.effect('fails with RemoteCallRefused carrying the status and Remote Control’s reason', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(
        (stageRemote) => {
          return Effect.flip(stageRemote.nextAct);
        },
        () => {
          return answered(400, {
            errorMessage: 'Object could not be resolved.',
          });
        },
      );

      assert.strictEqual(result._tag, 'RemoteCallRefused');
      assert.include(result.message, 'refused NextAct with 400: Object could not be resolved.');
      assert.propertyVal(result, 'status', 400);
    });
  });

  it.effect('names no reason where a refusal gives none', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(
        (stageRemote) => {
          return Effect.flip(stageRemote.nextAct);
        },
        () => {
          return answered(500);
        },
      );

      assert.include(result.message, 'refused NextAct with 500: no reason given');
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

  it.effect('reads and writes a property of any object by its object path, as the documented session did', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;

      const { requests, result } = yield* againstRemote(
        (stageRemote) => {
          return Effect.gen(function* () {
            const refused = yield* Effect.flip(
              stageRemote.writeProperty({
                objectPath: STAGE,
                propertyName: 'Seconds',
                value: 0,
              }),
            );

            const seconds = yield* stageRemote.readProperty({
              objectPath: STAGE,
              propertyName: 'Seconds',
            });

            return [refused.message, seconds];
          });
        },
        (request) => {
          if (isRead(request.body)) {
            return answered(200, session.readSeconds);
          }

          return answered(400, session.secondsRefused);
        },
      );

      assert.deepStrictEqual(bodiesOf(requests), [
        {
          access: 'WRITE_ACCESS',
          objectPath: STAGE,
          propertyName: 'Seconds',
          propertyValue: {
            Seconds: 0,
          },
        },
        {
          access: 'READ_ACCESS',
          objectPath: STAGE,
          propertyName: 'Seconds',
        },
      ]);
      assert.deepStrictEqual(result, [`Remote Control refused ${STAGE}.Seconds with 400: Property is not writeable because it has the EditConst flag.`, 16.25]);
    });
  });

  it.effect('reads null where the answer names no value for the property', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.readProperty({
            objectPath: STAGE,
            propertyName: 'Seconds',
          });
        },
        () => {
          return accepted();
        },
      );

      assert.isNull(result);
    });
  });
});
