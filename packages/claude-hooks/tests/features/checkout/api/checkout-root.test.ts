import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option, Path } from 'effect';

import { checkoutRoot } from '#src/features/checkout/api/checkout-root.ts';
import { worktreeOfInstalledCheckout } from '#tests/helpers/workspace-checkout.ts';

layer(NodeServices.layer)('Checkout root', (it) => {
  it.effect('is the folder with a .git folder, for a directory inside a main checkout', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main',
        'apps/site/package.json': {},
      });

      const found = yield* checkoutRoot(path.join(root, 'apps', 'site'));

      assert.deepStrictEqual(found, Option.some(root));
    });
  });

  it.effect('is the folder with a .git file, for a directory inside a git worktree', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        '.git': 'gitdir: /elsewhere/.git/worktrees/agent',
        'packages/ui/package.json': {},
      });

      const found = yield* checkoutRoot(path.join(root, 'packages', 'ui'));

      assert.deepStrictEqual(found, Option.some(root));
    });
  });

  it.effect('is the nearest checkout, the worktree, for a directory inside a worktree inside a main checkout', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { worktree } = yield* worktreeOfInstalledCheckout;

      const found = yield* checkoutRoot(path.join(worktree, 'apps', 'site'));

      assert.deepStrictEqual(found, Option.some(worktree));
    });
  });

  it.effect('is none for a directory with no .git at or above it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const found = yield* checkoutRoot(root);

      assert.deepStrictEqual(found, Option.none());
    });
  });
});
