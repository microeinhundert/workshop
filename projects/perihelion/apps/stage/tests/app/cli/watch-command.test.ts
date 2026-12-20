import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { StageEndpoint } from '@microeinhundert/perihelion-remote-control';
import { sessionQuotes, stageStandIn } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect, Fiber } from 'effect';
import { TestConsole } from 'effect/testing';

import { remote } from '#tests/helpers/remote-stage.ts';

/**
 * Waits until the command line has printed a line, polling the test console.
 */
const firstLine = TestConsole.logLines.pipe(Effect.filterOrFail(Array.isReadonlyArrayNonEmpty), Effect.eventually, Effect.map(Array.headNonEmpty));

layer(NodeServices.layer)('Watch command', (it) => {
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
        Effect.forkChild,
      );

      const line = yield* firstLine;

      yield* Fiber.interrupt(watching);
      yield* standIn.unsubscribed;

      const received = yield* standIn.received;

      assert.strictEqual(
        line,
        '{"act":1,"beat":34.666666666666664,"controlSource":"playback","fixturesSource":"playback","isPlaying":false,"lasersSource":"playback","pitch":0,"rate":1,"seconds":16.25,"showSource":"playback","tempo":128,"trussesSource":"playback","view":"crane","yaw":0,"zoom":1.5}',
      );
      assert.deepStrictEqual(received, ['stage.subscribe', 'stage.unsubscribe']);
    });
  });
});
