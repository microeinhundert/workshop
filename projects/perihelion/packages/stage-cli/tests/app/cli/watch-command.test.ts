import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { StageEndpoint } from '@microeinhundert/perihelion-remote-control';
import { sessionQuotes, stageStandIn } from '@microeinhundert/perihelion-remote-control/testing';
import { forkUnawaited, inRealTime } from '@microeinhundert/test-kit';
import { Array, Effect, Fiber } from 'effect';
import { TestConsole } from 'effect/testing';

import { remote } from '#tests/helpers/remote-stage.ts';

/**
 * Waits until the command line has printed a line, polling the test console.
 */
const firstLine = TestConsole.logLines.pipe(Effect.filterOrFail(Array.isReadonlyArrayNonEmpty), Effect.eventually, Effect.map(Array.headNonEmpty), inRealTime('The first line of the watch'));

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Watch command', (it) => {
  it.effect('prints each state the stage pushes as one line of JSON, and unsubscribes when interrupted', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const standIn = yield* stageStandIn(session.statePush);

      const watching = yield* remote(['watch']).pipe(
        Effect.provideService(
          StageEndpoint,
          StageEndpoint.of({
            host: '127.0.0.1',
            httpPort: 1,
            webSocketPort: standIn.port,
          }),
        ),
        forkUnawaited,
      );

      const line = yield* firstLine;

      yield* Fiber.interrupt(watching).pipe(inRealTime('The interruption of the watch'));
      yield* standIn.unsubscribed.pipe(inRealTime('The unsubscription from the stage'));

      const received = yield* standIn.received;

      assert.strictEqual(
        line,
        '{"act":2,"areFlashesSoftened":false,"areScreensHeldBack":false,"beat":66.66666666666667,"colorPresets":[{"color":{"blue":0.009721219539642334,"green":0.04970657825469971,"red":1},"name":"Key"},{"color":{"blue":0.048171818256378174,"green":0.0012141093611717224,"red":0.4564110338687897},"name":"Accent"}],"controlSource":"playback","fixturesSource":"playback","flashesHeldBack":0,"flashesLeftOut":0,"flashForecast":"none-held-back","headsWithoutImage":0,"isFlashWarningGiven":true,"isLookingOverScore":false,"isPlaying":false,"lasersSource":"playback","lengthSeconds":90,"mostFlashesASecond":3,"mostFlashesInFiveSeconds":11,"openingSecondsLeft":0,"phase":"show","pitch":0,"pixelLinesSource":"playback","rate":1,"screenDrawings":[],"screenPresets":[{"layers":[{"level":0.4,"generator":"aurora","name":"Curtains"},{"blend":"screen","count":6,"generator":"rings","name":"Rings"}],"name":"House rings"}],"screens":[],"screensSource":"playback","seconds":31.25,"show":{"isLoading":false,"isNextReady":false},"showLengthSeconds":90,"showSeconds":31.25,"showSource":"playback","strobesSource":"playback","tempo":128,"track":{},"trussesSource":"playback","view":"crane","yaw":0,"zoom":1.5}',
      );
      assert.deepStrictEqual(received, ['stage.subscribe', 'stage.unsubscribe']);
    });
  });
});
