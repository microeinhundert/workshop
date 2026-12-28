import { NodeServices, NodeSocketServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { STAGE_ENDPOINT } from '@microeinhundert/perihelion-remote-control';
import { forkUntilSleeping, inRealTime, untilSleeping } from '@microeinhundert/test-kit';
import { Duration, Effect, Exit, Fiber, Scope } from 'effect';
import { TestClock } from 'effect/testing';

import { isPortFree } from '#src/features/playback/api/stage-port.ts';
import { hungProgram } from '#tests/helpers/playback/hung-program.ts';
import { freePort } from '#tests/helpers/playback/stage-fixtures.ts';

/**
 * How long one look at the port waits for an answer.
 */
const LOOK = Duration.seconds(3);

/**
 * An endpoint of the Stage nothing listens at.
 */
const unusedEndpoint = Effect.map(freePort, (webSocketPort) => {
  return {
    ...STAGE_ENDPOINT,
    webSocketPort,
  };
});

layer(NodeServices.layer)('isPortFree', (it) => {
  it.effect('is free where a connection is refused', () => {
    return Effect.gen(function* () {
      const endpoint = yield* unusedEndpoint;
      const isFree = yield* isPortFree(endpoint);

      assert.isTrue(isFree);
    });
  });

  it.effect('is taken where something answers', () => {
    return Effect.gen(function* () {
      const endpoint = yield* unusedEndpoint;

      yield* NodeSocketServer.make({
        host: endpoint.host,
        port: endpoint.webSocketPort,
      });

      const isFree = yield* isPortFree(endpoint);

      assert.isFalse(isFree);
    });
  });

  it.effect('is taken where neither an answer nor a refusal comes in time, twice', () => {
    return Effect.gen(function* () {
      const endpoint = yield* unusedEndpoint;

      yield* hungProgram(endpoint);

      const looking = yield* forkUntilSleeping(isPortFree(endpoint), LOOK);

      yield* TestClock.adjust(LOOK);
      yield* untilSleeping(looking, LOOK);
      yield* TestClock.adjust(LOOK);

      const isFree = yield* Fiber.join(looking);

      assert.isFalse(isFree);
    });
  });

  it.effect('looks again where the first look got no answer in time, as where this program itself stood still', () => {
    return Effect.gen(function* () {
      const endpoint = yield* unusedEndpoint;
      const scope = yield* Effect.scope;
      const program = yield* Scope.fork(scope);

      yield* Scope.provide(hungProgram(endpoint), program);

      const looking = yield* forkUntilSleeping(isPortFree(endpoint), LOOK);

      yield* Scope.close(program, Exit.void);
      yield* TestClock.adjust(LOOK);

      const isFree = yield* Fiber.join(looking).pipe(inRealTime('the second look'));

      assert.isTrue(isFree);
    });
  });
});
