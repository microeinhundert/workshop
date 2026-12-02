import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { prepareSitesCheckoutCommand } from '#src/app/cli/prepare-sites-checkout-command.ts';
import { unhostedCheckout } from '#tests/helpers/fake-workspace.ts';

/**
 * The command line, run on the given arguments.
 */
const prepareSitesCheckout = Command.runWith(prepareSitesCheckoutCommand, {
  version: '0.0.0',
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('Prepare Sites checkout command', (it) => {
  it.effect('refuses a directory that is no checkout of the projects/studio/apps/site/ subtree', () => {
    return Effect.gen(function* () {
      const checkout = yield* unhostedCheckout({
        name: '@microeinhundert/studio-site',
      });

      const failure = yield* Effect.flip(prepareSitesCheckout([checkout]));

      assert.strictEqual(failure._tag, 'PreparationFailed');
    });
  });

  it.effect('fails with its help when the checkout does not exist', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(prepareSitesCheckout(['/no/such/checkout']));

      assert.strictEqual(failure._tag, 'ShowHelp');
    });
  });

  it.effect('fails with its help when no checkout is named', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(prepareSitesCheckout([]));

      assert.strictEqual(failure._tag, 'ShowHelp');
    });
  });
});
