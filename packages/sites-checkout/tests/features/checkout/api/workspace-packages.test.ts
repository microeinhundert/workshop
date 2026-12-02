import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, Record } from 'effect';

import { readWorkspacePackages } from '#src/features/checkout/api/workspace-packages.ts';

layer(NodeServices.layer, {
  buildPerTest: true,
})('Workspace packages', (it) => {
  it.effect('lists the packages the root workspace globs name by name, nested globs included, skipping plain files and folders without a manifest', () => {
    return Effect.gen(function* () {
      const repository = yield* temporaryDirectory({
        'package.json': {
          name: 'repository',
          workspaces: ['packages/*', 'projects/*/packages/*'],
        },
        'packages/.DS_Store': 'junk',
        'packages/alpha/package.json': {
          name: '@studio/alpha',
        },
        'packages/notes/README.md': '# Notes\n',
        'packages/README.md': '# Packages\n',
        'projects/atlas/packages/ui/package.json': {
          name: '@studio/atlas-ui',
        },
      });

      const workspace = yield* readWorkspacePackages(repository);

      assert.deepStrictEqual(Record.keys(workspace), ['@studio/alpha', '@studio/atlas-ui']);
      assert.strictEqual(workspace['@studio/alpha']?.directory, 'packages/alpha');
      assert.strictEqual(workspace['@studio/atlas-ui']?.directory, 'projects/atlas/packages/ui');
    });
  });
});
