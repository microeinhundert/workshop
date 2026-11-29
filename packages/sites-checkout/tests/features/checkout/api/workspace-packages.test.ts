import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, Record } from 'effect';

import { readWorkspacePackages } from '#src/features/checkout/api/workspace-packages.ts';

layer(NodeServices.layer, {
  buildPerTest: true,
})('Workspace packages', (it) => {
  it.effect('lists the packages of packages/ by name, skipping plain files and folders without a manifest', () => {
    return Effect.gen(function* () {
      const repository = yield* temporaryDirectory({
        'packages/.DS_Store': 'junk',
        'packages/alpha/package.json': {
          name: '@studio/alpha',
        },
        'packages/notes/README.md': '# Notes\n',
        'packages/README.md': '# Packages\n',
      });

      const workspace = yield* readWorkspacePackages(repository);

      assert.deepStrictEqual(Record.keys(workspace), ['@studio/alpha']);
      assert.strictEqual(workspace['@studio/alpha']?.directory, 'packages/alpha');
    });
  });
});
