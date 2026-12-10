import { Array, Effect, MutableHashMap, pipe, String } from 'effect';

import type { Studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Forgets the cached previews of the fixture's storage whose key ends with the name, such as `tile-320`, so the next
 * read of one renders it again.
 */
export const forgetPreviews = (fixture: Studio, name: string) => {
  return Effect.sync(() => {
    const { objects } = fixture.bucket.stored;

    const cached = pipe(
      objects,
      MutableHashMap.keys,
      Array.fromIterable,
      Array.filter((key) => {
        return pipe(key, String.includes('/previews/')) && pipe(key, String.endsWith(name));
      }),
    );

    Array.forEach(cached, (key) => {
      MutableHashMap.remove(objects, key);
    });
  });
};
