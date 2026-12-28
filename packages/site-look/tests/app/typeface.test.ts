import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import { SITE_FONTS } from '#src/app/site-look.ts';
import { LATIN_FONT_FILE, TYPEFACE_DIRECTORY, TYPEFACE_STYLESHEET } from '#src/app/typeface.ts';

layer(NodeServices.layer)('The typeface', (it) => {
  it.effect('is a stylesheet of the family the text is set in, beside each file it names and their license', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const files = yield* fileSystem.readDirectory(TYPEFACE_DIRECTORY);
      const stylesheet = yield* fileSystem.readFileString(path.join(TYPEFACE_DIRECTORY, TYPEFACE_STYLESHEET));

      const named = pipe(
        stylesheet,
        String.matchAll(/url\('\.\/(?<file>[^']+)'\)/gu),
        Array.fromIterable,
        Array.map(({ groups }) => {
          return `${groups?.file}`;
        }),
      );

      assert.include(named, LATIN_FONT_FILE);
      assert.sameMembers([...files], [...named, TYPEFACE_STYLESHEET, 'OFL.txt']);
      assert.include(stylesheet, `font-family: ${Array.headNonEmpty(String.split(SITE_FONTS.text, ','))};`);
    });
  });
});
