import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { neverAnswering, scriptedFetch, stubClient } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber } from 'effect';
import { HttpClient } from 'effect/http';
import { TestClock } from 'effect/testing';

import { deployedReleasesAt } from '#src/shared/api/deployed-site.ts';

/**
 * The address of a site the tests stand in for; no request leaves the test's `fetch`.
 */
const SITE = 'http://127.0.0.1:4873';

layer(NodeServices.layer)('deployedReleasesAt', (it) => {
  it.effect('fails with DeploymentUnreadable where the site does not answer within 20 seconds', () => {
    return Effect.gen(function* () {
      const client = yield* stubClient(neverAnswering().run);
      const fiber = yield* deployedReleasesAt(SITE).pipe(Effect.provideService(HttpClient.HttpClient, client), Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(Duration.seconds(20));

      const failure = yield* Fiber.join(fiber);

      assert.strictEqual(failure.message, `${SITE}/releases.json did not answer within 20 seconds: run the check again once the site answers.`);
    });
  });

  it.effect('takes a connection that drops while the list is read for a site that could not be reached, not for a list to write again', () => {
    return Effect.gen(function* () {
      const dropped = scriptedFetch(() => {
        const body = new ReadableStream({
          pull: (controller) => {
            controller.error(new Error('socket hang up'));
          },
        });

        return Promise.resolve(new Response(body));
      });

      const client = yield* stubClient(dropped.run);
      const failure = yield* deployedReleasesAt(SITE).pipe(Effect.provideService(HttpClient.HttpClient, client), Effect.flip);

      assert.include(failure.message, `${SITE}/releases.json could not be reached (DecodeError: Error: socket hang up)`);
    });
  });
});
