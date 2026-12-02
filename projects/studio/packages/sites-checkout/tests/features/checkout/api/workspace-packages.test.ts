import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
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
          name: '@microeinhundert/alpha',
        },
        'packages/notes/README.md': '# Notes\n',
        'packages/README.md': '# Packages\n',
        'projects/atlas/packages/ui/package.json': {
          name: '@microeinhundert/atlas-ui',
        },
      });

      const workspace = yield* readWorkspacePackages(repository);

      assert.deepStrictEqual(Record.keys(workspace), ['@microeinhundert/alpha', '@microeinhundert/atlas-ui']);
      assert.strictEqual(workspace['@microeinhundert/alpha']?.directory, 'packages/alpha');
      assert.strictEqual(workspace['@microeinhundert/atlas-ui']?.directory, 'projects/atlas/packages/ui');
    });
  });
});
