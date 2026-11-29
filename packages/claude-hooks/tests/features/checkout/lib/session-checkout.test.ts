import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path, Stdio } from 'effect';

import { sessionCheckout } from '#src/features/checkout/lib/session-checkout.ts';
import { hookStdio, sessionStartInput } from '#tests/helpers/hook-input.ts';
import { worktreeOfInstalledCheckout } from '#tests/helpers/workspace-checkout.ts';

layer(NodeServices.layer)('Session checkout', (it) => {
  it.effect('is the worktree an agent works in, not the main checkout around it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { worktree } = yield* worktreeOfInstalledCheckout;

      const checkout = yield* sessionCheckout.pipe(Effect.provideService(Stdio.Stdio, hookStdio(sessionStartInput(path.join(worktree, 'apps', 'site')))));

      assert.strictEqual(checkout, worktree);
    });
  });

  it.effect('is the working directory itself when it is inside no checkout', () => {
    return Effect.gen(function* () {
      const directory = yield* temporaryDirectory();

      const checkout = yield* sessionCheckout.pipe(Effect.provideService(Stdio.Stdio, hookStdio(sessionStartInput(directory))));

      assert.strictEqual(checkout, directory);
    });
  });
});
