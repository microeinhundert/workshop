import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { ConfigProvider, Effect, pipe, String } from 'effect';

import { pack } from '#src/shared/lib/pack.ts';

layer(NodeServices.layer)('A pack of a package', (it) => {
  it.effect('says that vp pack could not run where no vp is found', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'package.json': '{"name": "stand-in"}\n',
      });

      // A PATH with no vp in it, so that only the `node_modules/.bin` folders of the package and above are searched.
      const failure = yield* pack(root, 'dist').pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown({
            PATH: '/nonexistent',
          }),
        ),
        Effect.flip,
      );

      assert.strictEqual(failure._tag, 'PackFailed');
      assert.isTrue(pipe(failure.message, String.startsWith('vp pack could not run: ')));
    });
  });

  it.effect('fails with the exit code of vp pack', () => {
    return Effect.gen(function* () {
      // A folder outside any workspace, with no package manifest, which vp pack refuses.
      const root = yield* temporaryDirectory();

      const failure = yield* Effect.flip(pack(root, 'dist'));

      assert.strictEqual(failure._tag, 'PackFailed');
      assert.match(failure.message, /^vp pack exited \d+; its output is above\.$/u);
    });
  });
});
