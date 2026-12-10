import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, ConfigProvider, Effect, Option, Path, pipe, String } from 'effect';

import { packEnvironment } from '#tooling/pack/pack-environment.ts';

layer(NodeServices.layer)('The environment of the pack step', (it) => {
  it.effect('puts the bin folders of the package and its ancestors before the inherited PATH, as `npm run` does, so that `vp` resolves without it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'node_modules/.bin/vp': '',
        'projects/kit/package.json': '{}\n',
      });

      const environment = yield* packEnvironment(path.join(root, 'projects', 'kit')).pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown({
            PATH: '/usr/bin',
          }),
        ),
      );

      const entries = String.split(environment.PATH, ':');

      assert.deepStrictEqual(Array.head(entries), Option.some(path.join(root, 'projects', 'kit', 'node_modules', '.bin')));
      assert.include(entries, path.join(root, 'node_modules', '.bin'));
      assert.isTrue(pipe(environment.PATH, String.endsWith('/usr/bin')));
    });
  });
});
