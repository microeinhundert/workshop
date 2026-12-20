import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { StageEndpoint } from '@microeinhundert/perihelion-remote-control';
import { sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect, Result } from 'effect';

import { againstStage, remote } from '#tests/helpers/remote-stage.ts';

/**
 * A stage endpoint where nothing listens.
 */
const NOWHERE = StageEndpoint.of({
  host: '127.0.0.1',
  httpPort: 1,
  webSocketPort: 1,
});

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
      assert.isTrue(Result.isFailure(refused.result));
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
        '{"act":0,"beat":6.652388182219608,"controlSource":"playback","fixturesSource":"playback","isPlaying":true,"lasersSource":"playback","pitch":0,"rate":1,"seconds":3.118306960415441,"showSource":"playback","tempo":128,"trussesSource":"playback","view":"floor","yaw":0,"zoom":1}',
      ]);
    });
  });

  it.effect('fails with RemoteRequestFailed where Remote Control refuses the call', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstStage(['next-act'], 400, {
        errorMessage: 'Function NextAct was not found.',
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure.message, 'Remote Control refused NextAct with 400: Function NextAct was not found.');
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
          access: 'WRITE_ACCESS',
          objectPath: light,
          propertyName: 'Intensity',
          propertyValue: {
            Intensity: 0,
          },
        },
      ]);
      assert.deepStrictEqual(read.printed, [`wrote ${light}.Intensity`, '4']);
    });
  });

  it.effect('--websocket and watch reach the stage’s WebSocket port', () => {
    return Effect.gen(function* () {
      const info = yield* remote(['info', '--websocket']).pipe(Effect.provideService(StageEndpoint, NOWHERE), Effect.flip);
      const watched = yield* remote(['watch']).pipe(Effect.provideService(StageEndpoint, NOWHERE), Effect.flip);

      assert.strictEqual(info._tag, 'RemoteRequestFailed');
      assert.include(info.message, '127.0.0.1:1 could not be reached');
      assert.strictEqual(watched._tag, 'RemoteRequestFailed');
      assert.include(watched.message, '127.0.0.1:1 could not be reached');
    });
  });
});
