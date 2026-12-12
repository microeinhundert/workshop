import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Path, pipe, String } from 'effect';

import { OWN_SOURCES } from '#tooling/pack/bundle-config.ts';

layer(NodeServices.layer)('The test settings', (it) => {
  it.effect('are no source of the bundle, so changing one does not mark dist not current', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const hashed = Array.some(OWN_SOURCES, (source) => {
        return pipe(path.join('tooling', 'test', 'test-settings.ts'), String.startsWith(source));
      });

      assert.isFalse(hashed);
    });
  });
});
