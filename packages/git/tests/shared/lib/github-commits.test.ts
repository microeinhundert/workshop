import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path } from 'effect';

import { committedPaths, ownCommits } from '#src/shared/lib/github-commits.ts';
import { BY_GITHUB, git } from '#tests/helpers/hermetic-git.ts';
import { DEADLINE, repository } from '#tests/helpers/working-copy-repository.ts';

/**
 * The messages of the commits `ownCommits` gives, in its order.
 */
const ownMessages = Effect.fnUntraced(function* (root: string, since: string) {
  const commits = yield* ownCommits(root, since, DEADLINE);

  return Array.map(commits, ({ message }) => {
    return message;
  });
});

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
  it.effect('ownCommits gives the commits since another with their whole messages, newest first, those merged in here included', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      yield* git(root, ['switch', '--quiet', '--create', 'side']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Beside'], {
        GIT_COMMITTER_DATE: '2026-01-01T10:00:00Z',
      });
      yield* git(root, ['switch', '--quiet', '--create', 'topic', 'main']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'First\n\nIts body.\n\nIts end.'], {
        GIT_COMMITTER_DATE: '2026-01-01T11:00:00Z',
      });
      yield* git(root, ['merge', '--quiet', '--message', 'Take the side in', 'side']);

      const messages = yield* ownMessages(root, 'main');
      const none = yield* ownMessages(root, 'topic');
      const failure = yield* Effect.flip(ownCommits(root, '--all', DEADLINE));

      assert.deepStrictEqual(messages, ['Take the side in\n', 'First\n\nIts body.\n\nIts end.\n', 'Beside\n']);
      assert.deepStrictEqual(none, []);
      assert.strictEqual(failure.reason._tag, 'GitRefused');
    });
  });

  it.effect('ownCommits leaves out a pull request GitHub squashed, and no other commit GitHub made', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      yield* git(root, ['branch', 'start']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Squashed (#12)\n\nIts body.'], BY_GITHUB);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Merge the two guides'], BY_GITHUB);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Close the issue (#13)']);

      const messages = yield* ownMessages(root, 'start');

      assert.deepStrictEqual(messages, ['Close the issue (#13)\n', 'Merge the two guides\n']);
    });
  });

  it.effect('ownCommits leaves out the commits a merge by GitHub brought in, and no other', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      yield* git(root, ['branch', 'start']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Own, below the other']);
      yield* git(root, ['switch', '--quiet', '--create', 'another']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Another’s']);
      yield* git(root, ['switch', '--quiet', 'main']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Own, beside it']);
      yield* git(root, ['merge', '--quiet', '--no-ff', '--message', 'Merge pull request #12', 'another'], BY_GITHUB);

      const messages = yield* ownMessages(root, 'start');

      assert.deepStrictEqual(messages, ['Merge pull request #12\n', 'Own, beside it\n', 'Own, below the other\n']);
    });
  });

  it.effect('committedPaths lists each path the commits changed once, whatever its name, and none for no commit', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      yield* stage(root, ['größe.md', 'README.md'], 'first\n');
      yield* git(root, ['commit', '--quiet', '--message', 'First']);
      yield* stage(root, ['between.md'], 'between\n');
      yield* git(root, ['commit', '--quiet', '--message', 'Between']);
      yield* stage(root, ['README.md'], 'second\n');
      yield* git(root, ['commit', '--quiet', '--message', 'Second']);

      const paths = yield* committedPaths(root, ['HEAD', 'HEAD~2'], DEADLINE);
      const none = yield* committedPaths(root, [], DEADLINE);
      const failure = yield* Effect.flip(committedPaths(root, ['--all'], DEADLINE));

      assert.sameMembers([...paths], ['größe.md', 'README.md']);
      assert.deepStrictEqual(none, []);
      assert.strictEqual(failure.reason._tag, 'GitRefused');
    });
  });

  it.effect('committedPaths lists of a merge only what it has otherwise than git merges it: a conflict settled, a file edited', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      yield* git(root, ['switch', '--quiet', '--create', 'side']);
      yield* stage(root, ['README.md', 'side.md'], 'theirs\n');
      yield* git(root, ['commit', '--quiet', '--message', 'Beside']);
      yield* git(root, ['switch', '--quiet', 'main']);
      yield* git(root, ['merge', '--quiet', '--no-ff', '--no-commit', 'side']);
      yield* stage(root, ['README.md', 'edited.md'], 'here\n');
      yield* git(root, ['commit', '--quiet', '--message', 'Take the side in']);

      const paths = yield* committedPaths(root, ['HEAD'], DEADLINE);

      assert.sameMembers([...paths], ['README.md', 'edited.md']);
    });
  });

  it.effect('committedPaths lists nothing of a merge of more than two branches, and all of the commits beside it', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      yield* git(root, ['branch', 'one']);
      yield* git(root, ['switch', '--quiet', '--create', 'two']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Two']);
      yield* git(root, ['switch', '--quiet', 'one']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'One']);
      yield* git(root, ['switch', '--quiet', 'main']);
      yield* stage(root, ['own.md'], 'own\n');
      yield* git(root, ['commit', '--quiet', '--message', 'Own']);
      yield* git(root, ['merge', '--quiet', '--message', 'Take both in', 'one', 'two']);

      const paths = yield* committedPaths(root, ['HEAD', 'HEAD^1'], DEADLINE);

      assert.deepStrictEqual(paths, ['own.md']);
    });
  });
});
