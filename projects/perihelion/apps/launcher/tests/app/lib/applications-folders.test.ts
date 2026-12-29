import { layer } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Effect, Path } from 'effect';

import { applicationsFolders } from '#src/app/lib/applications-folders.ts';

layer(Path.layer)('applicationsFolders', (it) => {
  it.effect('names the folder of the Mac and the one of the person where the Launcher offers to move', () => {
    return Effect.gen(function* () {
      const folders = yield* applicationsFolders('/Users/ada', true);

      assertSome(folders, {
        home: '/Users/ada/Applications',
        shared: '/Applications',
      });
    });
  });

  it.effect('names none where it does not offer to', () => {
    return Effect.gen(function* () {
      const folders = yield* applicationsFolders('/Users/ada', false);

      assertNone(folders);
    });
  });
});
