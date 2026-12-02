import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Order, Path } from 'effect';

import { copyPackage } from '#src/features/checkout/api/package-copy.ts';
import { fakeWorkspace } from '#tests/helpers/fake-workspace.ts';

/**
 * Every file below a directory, relative to it, in order.
 */
const filesBelow = Effect.fnUntraced(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(directory, {
    recursive: true,
  });

  const files = yield* Effect.filter(
    entries,
    (entry) => {
      return Effect.map(fileSystem.stat(path.join(directory, entry)), (info) => {
        return info.type === 'File';
      });
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Array.sort(files, Order.String);
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('Package copy', (it) => {
  it.effect('copies the tracked and the untracked, not ignored files and leaves ignored and deleted ones behind', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const repository = yield* fakeWorkspace;
      const target = yield* temporaryDirectory();

      yield* copyPackage(path.join(repository, 'packages/alpha'), target);

      const copied = yield* filesBelow(target);
      assert.deepStrictEqual(copied, ['.gitignore', 'index.js', 'lib/nested.js', 'package.json']);
    });
  });

  it.effect('keeps what a copied file holds', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const repository = yield* fakeWorkspace;
      const target = yield* temporaryDirectory();

      yield* copyPackage(path.join(repository, 'packages/alpha'), target);

      const nested = yield* fileSystem.readFileString(path.join(target, 'lib/nested.js'));
      assert.strictEqual(nested, 'export const nested = 1;\n');
    });
  });
});
