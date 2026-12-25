import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Duration, Effect, Result, Schema, Stream } from 'effect';

import { stateChanges } from '#src/shared/api/stage-state-changes.ts';
import { LaserIndex } from '#src/shared/model/lasers-command.ts';
import { RemoteCallRefused, RemoteCommandInvalid, StageVersionUnsupported } from '#src/shared/model/remote-control-failures.ts';
import type { RemoteRequest } from '#src/shared/model/remote-control.ts';
import { STAGE_API_VERSION } from '#src/shared/model/stage-api.ts';
import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { sessionQuotes, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { againstAnyStage, isVersionRequest } from '#tests/helpers/stage-remote-fixtures.ts';
import { stageStandIn } from '#tests/helpers/stand-in-stage.ts';
import { webSocketServicesTo } from '#tests/helpers/stand-in-web-socket.ts';

/**
 * How long a run on a real socket may take to settle before the test calls it hung.
 */
const SETTLING = Duration.seconds(3);

/**
 * The version after the client's.
 */
const NEWER = STAGE_API_VERSION + 1;

/**
 * The version before the client's.
 */
const OLDER = STAGE_API_VERSION - 1;

/**
 * The failure of a client that met a stage of another version.
 */
const unsupported = (stageVersion: number) => {
  return StageVersionUnsupported.make({
    clientVersion: STAGE_API_VERSION,
    message: `The stage speaks version ${stageVersion} of its Remote Control API and this client version ${STAGE_API_VERSION}. Bring both to one version: build the stage again (npm run unreal:build) and restart it, or update the client.`,
    stageVersion,
  });
};

/**
 * A stage that answers `GetApi` with the value and every other request with a body, an empty one where none is given.
 */
const stageOf = (api: Schema.Json, other: Schema.Json = {}) => {
  return (request: RemoteRequest) => {
    if (isVersionRequest(request)) {
      return answered(200, {
        ReturnValue: api,
      });
    }

    return answered(200, other);
  };
};

// Real sockets, which the test clock does not move on.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('The version of the stage’s API', (it) => {
  it.effect('fails a call to a stage of a newer or an older version with StageVersionUnsupported, naming both, and sends it nothing but GetApi', () => {
    return Effect.gen(function* () {
      const runs = yield* Effect.forEach(
        [NEWER, OLDER],
        (version) => {
          return againstAnyStage(
            (stageRemote) => {
              return Effect.result(stageRemote.nextAct);
            },
            // Another version may answer the rest of `GetApi` in another shape.
            stageOf({
              Version: version,
              WebSocketMessages: 'renamed',
            }),
          );
        },
        {
          concurrency: 1,
        },
      );

      const results = Array.map(runs, ({ result }) => {
        return result;
      });

      const bodies = Array.map(runs, ({ requests }) => {
        return bodiesOf(requests);
      });

      deepStrictEqual(results, [Result.fail(unsupported(NEWER)), Result.fail(unsupported(OLDER))]);
      assert.deepStrictEqual(bodies, [[stageCallOf('GetApi', {})], [stageCallOf('GetApi', {})]]);
    });
  });

  it.effect('is asked for once, before the first call, however many follow or start together', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;

      // The stage answers as the documented session's did, `GetApi` with what it said there.
      const { requests } = yield* againstAnyStage(
        (stageRemote) => {
          return Effect.gen(function* () {
            yield* Effect.all([stageRemote.nextAct, stageRemote.nextAct], {
              concurrency: 'unbounded',
            });
            yield* stageRemote.nextAct;
          });
        },
        () => {
          return answered(200, session.api);
        },
      );

      assert.deepStrictEqual(Array.map(requests, isVersionRequest), [true, false, false, false]);
    });
  });

  it.effect('is asked for again by the call after one whose question failed', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstAnyStage(
        (stageRemote) => {
          return Effect.all([Effect.result(stageRemote.nextAct), Effect.result(stageRemote.nextAct)], {
            concurrency: 1,
          });
        },
        () => {
          return answered(503, {
            errorMessage: 'still loading',
          });
        },
      );

      const refused = Result.fail(
        RemoteCallRefused.make({
          message: 'Remote Control refused GetApi with 503: still loading',
          status: 503,
        }),
      );

      deepStrictEqual(result, [refused, refused]);
      assert.deepStrictEqual(Array.map(requests, isVersionRequest), [true, true]);
    });
  });

  it.effect('is not asked for by a command the stage cannot take, which sends nothing', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstAnyStage(
        (stageRemote) => {
          return Effect.flip(
            stageRemote.setLasers({
              lasers: [
                {
                  bank: 'wing',
                  index: LaserIndex.make(2),
                  parameters: {},
                },
              ],
            }),
          );
        },
        stageOf({
          Version: NEWER,
          WebSocketMessages: [],
        }),
      );

      assert.isTrue(Schema.is(RemoteCommandInvalid)(result));
      assert.deepStrictEqual(requests, []);
    });
  });

  it.effect('is read from a stage of any version, whose routes are listed too', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstAnyStage(
        (stageRemote) => {
          return stageRemote.api;
        },
        stageOf({
          Version: NEWER,
          WebSocketMessages: [],
        }),
      );

      const info = yield* againstAnyStage(
        (stageRemote) => {
          return stageRemote.info;
        },
        stageOf(
          {
            Version: NEWER,
            WebSocketMessages: [],
          },
          {
            HttpRoutes: [],
          },
        ),
      );

      const routes = Array.map(info.requests, ({ route }) => {
        return route;
      });

      assert.strictEqual(result.version, NEWER);
      assert.deepStrictEqual(info.result, {
        routes: [],
      });
      assert.deepStrictEqual(routes, ['/remote/info']);
    });
  });

  it.effect('fails the state’s changes of a stage of another version too, without a subscription', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const standIn = yield* stageStandIn(session.statePush, NEWER);
      const services = yield* webSocketServicesTo(standIn.port);

      const failure = yield* stateChanges.pipe(Stream.runCollect, Effect.provideContext(services), Effect.flip, Effect.timeout(SETTLING));
      const received = yield* standIn.received;

      deepStrictEqual(failure, unsupported(NEWER));
      assert.deepStrictEqual(received, []);
    });
  });
});
