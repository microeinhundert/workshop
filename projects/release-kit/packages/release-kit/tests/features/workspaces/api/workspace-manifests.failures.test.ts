import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path } from 'effect';

import { folderRepository, rootOf } from '#src/features/workspaces/api/workspace-manifests.ts';

layer(NodeServices.layer)('The failures of the repository of a folder', (it) => {
  it.effect('name the missing package.json, with the fix that asks for a repository, from the root and from the repository alike', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const above = yield* temporaryDirectory({
        'inner/notes.md': '',
        'package.json': {
          name: 'above',
        },
      });

      const folder = path.join(above, 'inner');

      const root = yield* Effect.flip(rootOf(folder, folder));
      const repository = yield* Effect.flip(folderRepository(folder, folder));

      assert.strictEqual(root._tag, 'WorkspaceNotFound');
      assert.include(root.fix, 'Run release-kit in a repository whose root holds a `package.json`');
      assert.include(repository.fix, 'Run release-kit in a repository whose root holds a `package.json`');
      assert.include(repository.message, `No \`package.json\` was found in ${folder}`);
    });
  });

  it.effect('ask for valid manifests where a workspace manifest is not JSON', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'package.json': {
          name: 'repository',
          workspaces: ['packages/*'],
        },
        'packages/kit/package.json': 'not json',
      });

      const failure = yield* Effect.flip(folderRepository(folder));

      assert.strictEqual(failure._tag, 'WorkspaceNotFound');
      assert.include(failure.fix, 'valid JSON');
      assert.include(failure.message, 'could not be read');
    });
  });

  it.effect('ask for workspace globs inside the repository where one climbs out of it', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'package.json': {
          name: 'repository',
          workspaces: ['../*'],
        },
      });

      const failure = yield* Effect.flip(folderRepository(folder));

      assert.strictEqual(failure._tag, 'WorkspaceNotFound');
      assert.include(failure.message, '../*');
    });
  });
});
