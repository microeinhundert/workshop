import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, deepStrictEqual } from '@effect/vitest/utils';
import { STAGE_API_VERSION, STAGE_OBJECT_PATH, StageEndpoint } from '@microeinhundert/perihelion-remote-control';
import { sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect, Schema } from 'effect';
import { CliError } from 'effect/cli';

import { RemoteRequestFailed } from '#src/shared/model/stage-failures.ts';
import { againstOtherVersion, againstStage, remote } from '#tests/helpers/remote-stage.ts';

/**
 * A stage endpoint where nothing listens.
 */
const NOWHERE = StageEndpoint.of({
  host: '127.0.0.1',
  httpPort: 1,
  webSocketPort: 1,
});

/**
 * The version of the stage's API after the client's.
 */
const NEWER = STAGE_API_VERSION + 1;

/**
 * Writes a value as one line of JSON.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Remote command', (it) => {
  it.effect('set-view and set-transport call the stage actor over HTTP with the commands of the documented session', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const view = yield* againstStage(['set-view', '--view', 'crane', '--zoom', '1.5'], 200, {});
      const transport = yield* againstStage(['set-transport', '--time', '16.25'], 200, {});

      assert.deepStrictEqual(view.urls, ['http://127.0.0.1:30010/remote/object/call']);
      assert.deepStrictEqual(view.bodies, [stageCallOf('SetView', session.setView)]);
      assert.deepStrictEqual(transport.bodies, [stageCallOf('SetTransport', session.setTransport)]);
      assert.deepStrictEqual(transport.printed, ['showing crane', 'moved to 16.25 s']);
    });
  });

  it.effect('set-view takes its turn and tilt in degrees and refuses a tilt past 70', () => {
    return Effect.gen(function* () {
      const turned = yield* againstStage(['set-view', '--view', 'hall', '--yaw', '-30', '--pitch', '12.5'], 200, {});
      const refused = yield* againstStage(['set-view', '--view', 'hall', '--pitch', '80'], 200, {});

      assert.deepStrictEqual(turned.bodies, [
        stageCallOf('SetView', {
          Command: {
            Pitch: 12.5,
            View: 'Hall',
            Yaw: -30,
            Zoom: 1,
          },
        }),
      ]);
      assertFailure(
        refused.result,
        CliError.ShowHelp.make({
          commandPath: ['remote', 'set-view'],
          errors: [
            CliError.InvalidValue.make({
              expected: 'Expected -75 to 70',
              kind: 'flag',
              option: 'pitch',
              value: '80',
            }),
          ],
        }),
      );
      assert.deepStrictEqual(refused.bodies, []);
    });
  });

  it.effect('release releases the channels named, or every channel, and next-act jumps to the next Act', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const fixtures = yield* againstStage(['release', '--channel', 'fixtures'], 200, {});
      const all = yield* againstStage(['release'], 200, {});
      const next = yield* againstStage(['next-act'], 200, {});

      assert.deepStrictEqual(fixtures.bodies, [stageCallOf('Release', session.releaseFixtures)]);
      assert.deepStrictEqual(all.bodies, [stageCallOf('Release', session.releaseAll)]);
      assert.deepStrictEqual(next.bodies, [stageCallOf('NextAct', session.nextAct)]);
      assert.deepStrictEqual(next.printed, ['released fixtures', 'released every channel', 'moved to the next Act']);
    });
  });

  it.effect('get-state prints the state the stage answered as one line of JSON in the client’s words', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const { printed } = yield* againstStage(['get-state'], 200, session.firstState);

      assert.deepStrictEqual(printed, [
        '{"act":0,"areFlashesSoftened":false,"areScreensHeldBack":false,"beat":6.1155555629730225,"colorPresets":[{"color":{"blue":1,"green":0.4910208582878113,"red":0.06847816705703735},"name":"Key"},{"color":{"blue":1,"green":0.015996292233467102,"red":0.1441284716129303},"name":"Accent"}],"controlSource":"playback","fixturesSource":"playback","flashesHeldBack":0,"flashForecast":"none-held-back","headsWithoutImage":0,"isFlashWarningGiven":true,"isPlaying":true,"lasersSource":"playback","mostFlashesASecond":3,"mostFlashesInFiveSeconds":5,"openingSecondsLeft":0,"phase":"show","pitch":0,"pixelLinesSource":"playback","rate":1,"screenDrawings":[],"screenPresets":[],"screens":[],"screensSource":"playback","seconds":2.866666670143604,"showSource":"playback","strobesSource":"playback","tempo":128,"trussesSource":"playback","view":"floor","yaw":0,"zoom":1}',
      ]);
    });
  });

  it.effect('get-api prints the API the stage answered to GetApi, its version, another than the client’s too, and its WebSocket messages, as one line of JSON in the client’s words', () => {
    return Effect.gen(function* () {
      const { printed, sent } = yield* againstOtherVersion(NEWER, ['get-api']);

      const api = yield* encodeJson({
        version: NEWER,
        webSocketMessages: ['stage.subscribe', 'stage.unsubscribe'],
      });

      assert.strictEqual(sent, 1);
      assert.deepStrictEqual(printed, [api]);
    });
  });

  it.effect('fails with RemoteRequestFailed, naming both versions, where the stage speaks another version of the API, and sends it no command', () => {
    return Effect.gen(function* () {
      const { result, sent } = yield* againstOtherVersion(NEWER, ['set-view', '--view', 'crane']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(sent, 1);
      deepStrictEqual(
        failure,
        RemoteRequestFailed.make({
          message: `The stage speaks version ${NEWER} of its Remote Control API and this client version ${STAGE_API_VERSION}. Bring both to one version: build the stage again (npm run unreal:build) and restart it, or update the client.`,
        }),
      );
    });
  });

  it.effect('fails with RemoteRequestFailed where Remote Control refuses the call', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstStage(['next-act'], 400, {
        errorMessage: 'Function NextAct was not found.',
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        RemoteRequestFailed.make({
          message: 'Remote Control refused NextAct with 400: Function NextAct was not found.',
        }),
      );
    });
  });

  it.effect('get-property prints a property of the stage’s state, read on the stage actor as the documented session read Seconds, in the words get-state prints it in', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const seconds = yield* againstStage(['get-property', '--property', 'Seconds'], 200, session.readSeconds);

      const view = yield* againstStage(['get-property', '--property', 'View'], 200, {
        View: 'Floor',
      });

      const controlSource = yield* againstStage(['get-property', '--property', 'ControlSource'], 200, {
        ControlSource: 'Programmer',
      });

      assert.deepStrictEqual(seconds.bodies, [
        {
          access: 'READ_ACCESS',
          objectPath: STAGE_OBJECT_PATH,
          propertyName: 'Seconds',
        },
      ]);
      assert.deepStrictEqual(view.bodies, [
        {
          access: 'READ_ACCESS',
          objectPath: STAGE_OBJECT_PATH,
          propertyName: 'View',
        },
      ]);
      assert.deepStrictEqual(controlSource.printed, ['31.25', '"floor"', '"programmer"']);
    });
  });

  it.effect('get-property refuses a property the stage does not serve, and set-property is no command, both before sending anything', () => {
    return Effect.gen(function* () {
      const otherProperty = yield* againstStage(['get-property', '--property', 'bHidden'], 200, {});
      const write = yield* againstStage(['set-property', '--property', 'Seconds', '--value', '0'], 200, {});

      assertFailure(
        otherProperty.result,
        CliError.ShowHelp.make({
          commandPath: ['remote', 'get-property'],
          errors: [
            CliError.InvalidValue.make({
              expected: 'Expected Seconds, View or ControlSource',
              kind: 'flag',
              option: 'property',
              value: 'bHidden',
            }),
          ],
        }),
      );
      assertFailure(
        write.result,
        CliError.ShowHelp.make({
          commandPath: ['remote'],
          errors: [
            CliError.UnknownSubcommand.make({
              parent: ['remote'],
              subcommand: 'set-property',
              suggestions: ['get-property'],
            }),
            CliError.UnrecognizedOption.make({
              command: ['remote'],
              option: '--property',
              suggestions: [],
            }),
            CliError.UnrecognizedOption.make({
              command: ['remote'],
              option: '--value',
              suggestions: [],
            }),
          ],
        }),
      );
      assert.deepStrictEqual([...otherProperty.bodies, ...write.bodies], []);
    });
  });

  it.effect('fails with RemoteRequestFailed naming the field where the stage refuses one with 403, the field as its own key as the guard writes it', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstStage(['set-fixtures', '--id', '3', '--dimmer', '1'], 403, {
        errorMessage: 'Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.',
        field: 'Command.Fixtures[1].Index',
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        RemoteRequestFailed.make({
          message: 'The stage refused this SetFixtures: Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.',
        }),
      );
    });
  });

  it.effect('set-transport moves to any moment, the stage wrapping it into the Score, at a rate up to 8', () => {
    return Effect.gen(function* () {
      const moved = yield* againstStage(['set-transport', '--time', '95', '--rate', '8', '--playing'], 200, {});
      const tooFast = yield* againstStage(['set-transport', '--time', '0', '--rate', '9'], 200, {});

      assert.deepStrictEqual(moved.bodies, [
        stageCallOf('SetTransport', {
          Command: {
            bIsPlaying: true,
            Rate: 8,
            Seconds: 95,
          },
        }),
      ]);
      assertFailure(
        tooFast.result,
        CliError.ShowHelp.make({
          commandPath: ['remote', 'set-transport'],
          errors: [
            CliError.InvalidValue.make({
              expected: 'Expected 0 to 8',
              kind: 'flag',
              option: 'rate',
              value: '9',
            }),
          ],
        }),
      );
      assert.deepStrictEqual(tooFast.bodies, []);
    });
  });

  it.effect('--websocket and watch reach the stage’s WebSocket port', () => {
    return Effect.gen(function* () {
      const info = yield* remote(['info', '--websocket']).pipe(Effect.provideService(StageEndpoint, NOWHERE), Effect.flip);
      const watched = yield* remote(['watch']).pipe(Effect.provideService(StageEndpoint, NOWHERE), Effect.flip);

      const unreachable = RemoteRequestFailed.make({
        message: 'Remote Control at 127.0.0.1:1 could not be reached: SocketOpenError. Is the stage running (npm run unreal:game)?',
      });

      deepStrictEqual([info, watched], [unreachable, unreachable]);
    });
  });
});
