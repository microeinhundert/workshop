import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Effect, Path } from 'effect';
import { Argument, Command } from 'effect/cli';

import { prepareSitesCheckout } from '#src/features/checkout/lib/sites-checkout-preparation.ts';
import { failedWith } from '#src/shared/model/preparation-failures.ts';

/**
 * Prepares the checkout from the workspace this package belongs to.
 */
const prepareFromWorkspace = Effect.fn('prepareFromWorkspace')(
  function* (checkout: string) {
    const path = yield* Path.Path;
    const repository = yield* workspaceRoot(import.meta.dirname);

    yield* prepareSitesCheckout(repository, path.resolve(checkout));
  },
  Effect.catchTag('ManifestFolderMissing', failedWith('Could not locate the repository')),
);

/**
 * `prepare-sites-checkout <checkout>`: makes a checkout of the `projects/studio/apps/site/` subtree buildable on its own for ChatGPT
 * Sites.
 */
export const prepareSitesCheckoutCommand = Command.make(
  'prepare-sites-checkout',
  {
    checkout: Argument.Directory('checkout', {
      mustExist: true,
    }).pipe(Argument.withDescription('A checkout of the projects/studio/apps/site/ subtree')),
  },
  ({ checkout }) => {
    return prepareFromWorkspace(checkout);
  },
).pipe(Command.withDescription('Vendor the workspace packages the Site needs into a checkout of projects/studio/apps/site/ and write its lockfile'));
