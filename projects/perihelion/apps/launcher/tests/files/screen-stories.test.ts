import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, pipe, String, Struct } from 'effect';

import { MEASURED_SCREENS } from '#tests/helpers/measured-screens.ts';

/**
 * Where a story names the screen it shows.
 */
const SHOWN_SCREEN = /\n\s+screen: '(?<name>[^']+)',\n\s+\},\n(?!\s+component)/gu;

/**
 * The names of the screens the stories beside the page show.
 */
const storiedScreens = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.resolve(import.meta.dirname, '../../src/pages/launcher-page');
  const files = yield* fileSystem.readDirectory(folder);

  const texts = yield* Effect.forEach(
    Array.filter(files, String.endsWith('.stories.tsx')),
    (file) => {
      return fileSystem.readFileString(path.join(folder, file));
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatMap(texts, (text) => {
    return pipe(
      text,
      String.matchAll(SHOWN_SCREEN),
      Array.fromIterable,
      Array.flatMap(({ groups }) => {
        return Array.fromNullishOr(groups?.name);
      }),
    );
  });
});

layer(NodeServices.layer)('The stories of the screens', (it) => {
  it.effect('show every screen the test of the layout measures', () => {
    return Effect.gen(function* () {
      const storied = yield* storiedScreens;
      const measured = Array.map(MEASURED_SCREENS, Struct.get('name'));

      assert.deepStrictEqual(Array.difference(measured, storied), []);
    });
  });
});
