import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect } from 'effect';

import { checkedContexts } from '#src/features/workspace/lib/workspace-link-contexts.ts';
import { workspaceLinksSettings } from '#src/features/workspace/model/workspace-links.ts';

layer(NodeServices.layer)('The contexts of a checkout', (it) => {
  it.effect('say why the check could not finish when a workspace glob reaches outside the checkout', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'package.json': {
          name: 'acme',
          workspaces: ['../*'],
        },
      });

      const contexts = yield* checkedContexts(root, workspaceLinksSettings({}));

      assert.strictEqual(contexts.length, 1);
      assert.include(Array.join(contexts, ''), `Could not check that the checkout ${root} loads its own workspace packages`);
      assert.include(Array.join(contexts, ''), 'reaches outside the repository root');
    });
  });
});
