import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Path } from 'effect';

import { folderRepository } from '#src/features/workspaces/api/workspace-manifests.ts';

layer(NodeServices.layer)('The repository of a folder', (it) => {
  it.effect('drops a workspace whose manifest has no name and keeps the others', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'package.json': {
          name: 'repository',
          workspaces: ['packages/*'],
        },
        'packages/kit/package.json': {
          name: '@acme/kit',
        },
        'packages/nameless/package.json': {
          private: true,
        },
      });

      const repository = yield* folderRepository(path.join(root, 'packages', 'kit'));

      assert.deepStrictEqual(
        Array.map(repository.workspaces, ({ name }) => {
          return name;
        }),
        ['@acme/kit'],
      );
    });
  });
});
