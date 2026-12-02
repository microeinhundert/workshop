import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { generationPath } from '#tests/helpers/addresses.ts';
import { settlesWithin } from '#tests/helpers/request-end.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('The end of a request', () => {
  it.live('settles the promise kept with waitUntil for a page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/');
      yield* Effect.promise(() => {
        return response.text();
      });

      const isSettled = yield* settlesWithin(fixture, Duration.seconds(2));
      assert.deepStrictEqual([response.status, isSettled], [200, true]);
    });
  });

  it.live('settles the promise kept with waitUntil for a route miss', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/no-such-route');

      const isSettled = yield* settlesWithin(fixture, Duration.seconds(2));
      assert.deepStrictEqual([response.status, isSettled], [404, true]);
    });
  });

  it.live('settles the promise kept with waitUntil for a download once it has been read', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.get(generationPath('download', ref));

      yield* Effect.promise(() => {
        return response.arrayBuffer();
      });

      const isSettled = yield* settlesWithin(fixture, Duration.seconds(2));
      assert.deepStrictEqual([response.status, isSettled], [200, true]);
    });
  });
});
