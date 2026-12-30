import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import { LICENSES_DIRECTORY } from '#src/app/typeface.ts';

/**
 * The folder of the font and its stylesheet.
 */
const FONTS_DIRECTORY = `${import.meta.dirname}/../../src/app/fonts`;

layer(NodeServices.layer)('The typeface', (it) => {
  it.effect('is a stylesheet beside each file it names', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const files = yield* fileSystem.readDirectory(FONTS_DIRECTORY);
      const stylesheet = yield* fileSystem.readFileString(path.join(FONTS_DIRECTORY, 'typeface.css'));

      const named = pipe(
        stylesheet,
        String.matchAll(/url\('\.\/(?<file>[^']+)'\)/gu),
        Array.fromIterable,
        Array.map(({ groups }) => {
          return `${groups?.file}`;
        }),
      );

      assert.sameMembers([...files], [...named, 'typeface.css']);
    });
  });

  it.effect('brings the license of the font', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const license = yield* fileSystem.readFileString(path.join(LICENSES_DIRECTORY, 'roboto-flex-ofl.txt'));

      assert.isTrue(pipe(license, String.startsWith('Copyright 2011 The Roboto Flex Project Authors')));
      assert.include(license, 'SIL Open Font License, Version 1.1');
    });
  });
});
