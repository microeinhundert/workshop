import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { STAGE_OBJECT_PATH, StageEndpoint } from '@microeinhundert/perihelion-remote-control';
import { sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect, Result } from 'effect';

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
        '{"act":0,"beat":6.619482650756836,"controlSource":"playback","fixturesSource":"playback","isPlaying":true,"lasersSource":"playback","pitch":0,"rate":1,"seconds":3.1028824925422667,"showSource":"playback","tempo":128,"trussesSource":"playback","view":"floor","yaw":0,"zoom":1}',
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

  it.effect('get-property prints a property of the stage’s state, read on the stage actor, as the documented session read Seconds', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const seconds = yield* againstStage(['get-property', '--property', 'Seconds'], 200, session.readSeconds);

      const view = yield* againstStage(['get-property', '--property', 'View'], 200, {
        View: 'Floor',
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
      assert.deepStrictEqual(view.printed, ['31.25', '"Floor"']);
    });
  });

  it.effect('get-property refuses a property the stage does not serve, and set-property is no command, both before sending anything', () => {
    return Effect.gen(function* () {
      const otherProperty = yield* againstStage(['get-property', '--property', 'bHidden'], 200, {});
      const write = yield* againstStage(['set-property', '--property', 'Seconds', '--value', '0'], 200, {});

      const failures = yield* Effect.forEach(
        [otherProperty, write],
        (run) => {
          return Effect.flip(Effect.fromResult(run.result));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(failures, (failure) => {
          return failure._tag;
        }),
        ['ShowHelp', 'ShowHelp'],
      );
      assert.deepStrictEqual([...otherProperty.bodies, ...write.bodies], []);
    });
  });

  it.effect('fails with RemoteRequestFailed naming the field where the stage refuses one with 403, as the documented session refused one', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const { result } = yield* againstStage(['set-fixtures', '--id', '3', '--dimmer', '1'], 403, session.fixtureIndexRefused);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(`${failure._tag}: ${failure.message}`, 'RemoteRequestFailed: The stage refused this SetFixtures: Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.');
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
      assert.isTrue(Result.isFailure(tooFast.result));
      assert.deepStrictEqual(tooFast.bodies, []);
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
