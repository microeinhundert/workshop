import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { untrackedPaths } from '#src/shared/lib/working-copy.ts';
import { temporaryDirectory } from '#tests/helpers/temporary-directory.ts';
import { DEADLINE, repository } from '#tests/helpers/working-copy-repository.ts';

/**
 * A repository with an ignored file and three files git does not track yet, one of them under a name git would quote.
 */
const repositoryWithNewFiles = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* repository();

  yield* fileSystem.makeDirectory(path.join(root, 'docs', 'guides'), {
    recursive: true,
  });

  yield* fileSystem.writeFileString(path.join(root, '.gitignore'), '*.log\n');
  yield* fileSystem.writeFileString(path.join(root, 'build.log'), '');
  yield* fileSystem.writeFileString(path.join(root, 'docs', 'a "b" ü.md'), '');
  yield* fileSystem.writeFileString(path.join(root, 'docs', 'guides', 'start.md'), '');

  return root;
});

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Untracked files', (it) => {
  it.effect('lists the files git neither tracks nor ignores, whatever their names hold, from the folder it runs in', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryWithNewFiles;

      const fromRoot = yield* untrackedPaths(root, DEADLINE);
      const fromDocs = yield* untrackedPaths(path.join(root, 'docs'), DEADLINE);

      assert.sameMembers([...fromRoot], ['.gitignore', 'docs/a "b" ü.md', 'docs/guides/start.md']);
      assert.sameMembers([...fromDocs], ['a "b" ü.md', 'guides/start.md']);
    });
  });

  it.effect('lists the files below the given folders alone', () => {
    return Effect.gen(function* () {
      const root = yield* repositoryWithNewFiles;

      const guides = yield* untrackedPaths(root, DEADLINE, ['docs/guides']);

      assert.deepStrictEqual(guides, ['docs/guides/start.md']);
    });
  });

  it.effect('fails outside a working copy', () => {
    return Effect.gen(function* () {
      const outside = yield* temporaryDirectory();

      const failure = yield* Effect.flip(untrackedPaths(outside, DEADLINE));

      assert.strictEqual(failure.reason._tag, 'GitRefused');
    });
  });
});
