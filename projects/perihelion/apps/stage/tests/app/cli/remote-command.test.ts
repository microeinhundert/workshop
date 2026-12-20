import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { StageEndpoint } from '@microeinhundert/perihelion-remote-control';
import { bodyText, createRequests, scriptedFetch } from '@microeinhundert/test-kit';
import { Array, Effect, Schema } from 'effect';
import { Command } from 'effect/cli';
import { FetchHttpClient } from 'effect/http';
import { TestConsole } from 'effect/testing';

import { remoteCommand } from '#src/app/cli/remote-command.ts';

/**
 * The `remote` command line, run on the given arguments.
 */
const remote = Command.runWith(remoteCommand, {
  version: '0.0.0',
});

/**
 * Reads the JSON text of a request's body.
 */
const decodeJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Runs the command line against a Remote Control over HTTP that answers every request with the status and body.
 */
const againstStage = Effect.fnUntraced(function* (args: readonly string[], status: number, body: Schema.Json) {
  const fetch = scriptedFetch(() => {
    return Promise.resolve(
      Response.json(body, {
        status,
      }),
    );
  });

  const result = yield* remote(args).pipe(Effect.provideService(FetchHttpClient.Fetch, fetch.run), Effect.result);
  const requests = createRequests(fetch)('');

  const bodies = yield* Effect.forEach(
    requests,
    (request) => {
      return decodeJson(globalThis.String(bodyText(request.init?.body)));
    },
    {
      concurrency: 'unbounded',
    },
  );

  return {
    bodies,
    printed: yield* TestConsole.logLines,
    result,
    urls: Array.map(requests, (request) => {
      return request.url;
    }),
  };
});

/**
 * The object path of the stage actor.
 */
const STAGE = '/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Remote command', (it) => {
  it.effect('set-view calls SetView on the stage actor over HTTP with the View by its Unreal name', () => {
    return Effect.gen(function* () {
      const { bodies, printed, urls } = yield* againstStage(['set-view', '--view', 'front-row', '--zoom', '2'], 200, {});

      assert.deepStrictEqual(urls, ['http://127.0.0.1:30010/remote/object/call']);
      assert.deepStrictEqual(bodies, [
        {
          FunctionName: 'SetView',
          GenerateTransaction: false,
          ObjectPath: STAGE,
          Parameters: {
            Command: {
              Pitch: 0,
              View: 'FrontRow',
              Yaw: 0,
              Zoom: 2,
            },
          },
        },
      ]);
      assert.deepStrictEqual(printed, ['showing front-row']);
    });
  });

  it.effect('set-transport holds the Show at a moment unless --playing', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(['set-transport', '--time', '16.25'], 200, {});

      assert.deepStrictEqual(bodies, [
        {
          FunctionName: 'SetTransport',
          GenerateTransaction: false,
          ObjectPath: STAGE,
          Parameters: {
            Command: {
              bIsPlaying: false,
              Rate: 1,
              Seconds: 16.25,
            },
          },
        },
      ]);
    });
  });

  it.effect('get-state prints the stage’s state as one line of JSON in the client’s words', () => {
    return Effect.gen(function* () {
      const { printed } = yield* againstStage(['get-state'], 200, {
        ReturnValue: {
          Act: 1,
          Beat: 36.5,
          bIsPlaying: false,
          ControlSource: 'Remote',
          Rate: 0,
          Seconds: 17.109375,
          View: 'Crane',
        },
      });

      assert.deepStrictEqual(printed, ['{"act":1,"beat":36.5,"controlSource":"remote","isPlaying":false,"rate":0,"seconds":17.109375,"view":"crane"}']);
    });
  });

  it.effect('cue fails with RemoteRequestFailed where Remote Control refuses the call', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstStage(['cue'], 400, {
        errorMessage: 'Function Cue was not found.',
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure.message, 'Remote Control refused Cue with 400: Function Cue was not found.');
    });
  });

  it.effect('set-property writes a property of any object, get-property prints it', () => {
    return Effect.gen(function* () {
      const light = '/Game/Maps/Stage.Stage:PersistentLevel.SpotCentre.LightComponent0';
      const written = yield* againstStage(['set-property', '--object', light, '--property', 'Intensity', '--value', '0'], 200, {});

      const read = yield* againstStage(['get-property', '--object', light, '--property', 'Intensity'], 200, {
        Intensity: 4,
      });

      assert.deepStrictEqual(written.bodies, [
        {
          Access: 'WRITE_ACCESS',
          ObjectPath: light,
          PropertyName: 'Intensity',
          PropertyValue: {
            Intensity: 0,
          },
        },
      ]);
      assert.deepStrictEqual(read.printed, [`wrote ${light}.Intensity`, '4']);
    });
  });

  it.effect('--websocket reaches the stage’s WebSocket port', () => {
    return Effect.gen(function* () {
      const failure = yield* remote(['info', '--websocket']).pipe(
        Effect.provideService(
          StageEndpoint,
          StageEndpoint.of({
            host: '127.0.0.1',
            httpPort: 1,
            webSocketPort: 1,
          }),
        ),
        Effect.flip,
      );

      assert.strictEqual(failure._tag, 'RemoteRequestFailed');
      assert.include(failure.message, '127.0.0.1:1 could not be reached');
    });
  });
});
