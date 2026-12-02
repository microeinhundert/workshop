import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { checkBuiltSite } from '#tests/helpers/built-site.ts';

layer(NodeServices.layer)('checkBuiltSite', (it) => {
  it.effect('fails with the command that builds the site when the built folder is missing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      const failure = yield* Effect.flip(checkBuiltSite(path.join(folder, 'pages')));

      assert.strictEqual(failure._tag, 'SiteNotBuilt');
      assert.include(failure.message, 'npm run build');
      assert.include(failure.message, '...@microeinhundert/docs');
    });
  });

  it.effect('passes when the built folder is there', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      yield* checkBuiltSite(folder);
    });
  });
});
