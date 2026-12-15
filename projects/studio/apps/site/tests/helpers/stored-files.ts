import { Array, Effect, MutableHashMap } from 'effect';

import { ApplicationFixture } from '#tests/helpers/application-fixture.ts';

/**
 * The user's stored files, by key.
 */
export const storedFiles = Effect.gen(function* () {
  const { ports } = yield* ApplicationFixture;

  return ports.bucket.objects.pipe(MutableHashMap.keys, Array.fromIterable);
});
