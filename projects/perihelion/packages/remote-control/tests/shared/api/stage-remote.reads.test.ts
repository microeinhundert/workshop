import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Predicate } from 'effect';

import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { accepted, againstRemote, STAGE } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * The spot light's component whose property the tests read and write.
 */
const LIGHT = '/Game/Maps/Stage.Stage:PersistentLevel.SpotCentre.LightComponent0';

/**
 * Whether a request reads a property.
 */
const isRead = (body: Option.Option<unknown>) => {
  return Option.exists(body, (value) => {
    return Predicate.hasProperty(value, 'Access') && value.Access === 'READ_ACCESS';
  });
};

describe('Stage remote reads', () => {
  it.effect('reads the stage’s state from the return value of GetState', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.state;
        },
        () => {
          return answered(200, {
            ReturnValue: {
              Act: 2,
              Beat: 70,
              bIsPlaying: true,
              ControlSource: 'Score',
              Rate: 1,
              Seconds: 32.8125,
              View: 'FrontRow',
            },
          });
        },
      );

      assert.deepStrictEqual(bodiesOf(requests), [
        {
          FunctionName: 'GetState',
          GenerateTransaction: false,
          ObjectPath: STAGE,
          Parameters: {},
        },
      ]);
      assert.deepStrictEqual(result, {
        act: 2,
        beat: 70,
        controlSource: 'score',
        isPlaying: true,
        rate: 1,
        seconds: 32.8125,
        view: 'front-row',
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
          return Effect.flip(stageRemote.cue);
        },
        () => {
          return answered(400, {
            errorMessage: 'Object could not be resolved.',
          });
        },
      );

      assert.strictEqual(result._tag, 'RemoteCallRefused');
      assert.include(result.message, 'refused Cue with 400: Object could not be resolved.');
      assert.propertyVal(result, 'status', 400);
    });
  });

  it.effect('names no reason where a refusal gives none', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(
        (stageRemote) => {
          return Effect.flip(stageRemote.cue);
        },
        () => {
          return answered(500);
        },
      );

      assert.include(result.message, 'refused Cue with 500: no reason given');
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
            ActivePreset: {},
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

  it.effect('reads and writes a property of any object by its object path', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote(
        (stageRemote) => {
          return Effect.gen(function* () {
            yield* stageRemote.writeProperty({
              objectPath: LIGHT,
              propertyName: 'Intensity',
              value: 0,
            });

            return yield* stageRemote.readProperty({
              objectPath: LIGHT,
              propertyName: 'Intensity',
            });
          });
        },
        (request) => {
          if (isRead(request.body)) {
            return answered(200, {
              Intensity: 0,
            });
          }

          return accepted();
        },
      );

      assert.deepStrictEqual(bodiesOf(requests), [
        {
          Access: 'WRITE_ACCESS',
          ObjectPath: LIGHT,
          PropertyName: 'Intensity',
          PropertyValue: {
            Intensity: 0,
          },
        },
        {
          Access: 'READ_ACCESS',
          ObjectPath: LIGHT,
          PropertyName: 'Intensity',
        },
      ]);
      assert.strictEqual(result, 0);
    });
  });

  it.effect('reads null where the answer names no value for the property', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.readProperty({
            objectPath: LIGHT,
            propertyName: 'Intensity',
          });
        },
        () => {
          return answered(200, {});
        },
      );

      assert.isNull(result);
    });
  });
});
