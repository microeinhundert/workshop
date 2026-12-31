import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { locallyCommittedPaths } from '#src/shared/lib/github-commits.ts';
import { BY_GITHUB, git } from '#tests/helpers/hermetic-git.ts';
import { DEADLINE, repository } from '#tests/helpers/working-copy-repository.ts';

/**
 * Writes a text to files of a repository and stages them.
 */
const stage = Effect.fnUntraced(function* (root: string, files: readonly string[], text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.writeFileString(path.join(root, file), text);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* git(root, ['add', '--all']);
});

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('GitHub commits', (it) => {
  it.effect('locallyCommittedPaths lists each path a commit made outside GitHub changed once, whatever its name', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      yield* git(root, ['branch', 'start']);
      yield* stage(root, ['größe.md', 'README.md'], 'first\n');
      yield* git(root, ['commit', '--quiet', '--message', 'First']);
      yield* stage(root, ['merged.md'], 'merged\n');
      yield* git(root, ['commit', '--quiet', '--message', 'Merged'], BY_GITHUB);
      yield* stage(root, ['README.md'], 'second\n');
      yield* git(root, ['commit', '--quiet', '--message', 'Second']);

      const paths = yield* locallyCommittedPaths(root, 'start', DEADLINE);
      const failure = yield* Effect.flip(locallyCommittedPaths(root, '--all', DEADLINE));

      assert.sameMembers([...paths], ['größe.md', 'README.md']);
      assert.strictEqual(failure.reason._tag, 'GitRefused');
    });
  });

  it.effect('locallyCommittedPaths lists nothing where GitHub made every commit, or there is none', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      yield* git(root, ['branch', 'start']);
      yield* stage(root, ['merged.md'], 'merged\n');
      yield* git(root, ['commit', '--quiet', '--message', 'Merged'], BY_GITHUB);

      const byGitHub = yield* locallyCommittedPaths(root, 'start', DEADLINE);
      const none = yield* locallyCommittedPaths(root, 'main', DEADLINE);

      assert.deepStrictEqual(byGitHub, []);
      assert.deepStrictEqual(none, []);
    });
  });

  it.effect('locallyCommittedPaths lists of a merge only what it settled itself', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      yield* git(root, ['switch', '--quiet', '--create', 'topic']);
      yield* git(root, ['switch', '--quiet', 'main']);
      yield* stage(root, ['README.md', 'merged.md'], 'theirs\n');
      yield* git(root, ['commit', '--quiet', '--message', 'Merged'], BY_GITHUB);
      yield* git(root, ['switch', '--quiet', 'topic']);
      yield* git(root, ['merge', '--quiet', '--no-ff', '--no-commit', 'main']);
      yield* stage(root, ['README.md'], 'settled\n');
      yield* git(root, ['commit', '--quiet', '--message', 'Take main in']);

      const paths = yield* locallyCommittedPaths(root, 'topic~1', DEADLINE);

      assert.deepStrictEqual(paths, ['README.md']);
    });
  });
});
