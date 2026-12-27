import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { type FileTree, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Option, String } from 'effect';

import { Git } from '#src/shared/api/git.ts';
import { committedRepository } from '#tests/helpers/changesets-repository.ts';

/**
 * A repository of one committed file, `CHANGELOG.md`.
 */
const changelogRepository = () => {
  return committedRepository({
    'CHANGELOG.md': '# @acme/widgets\n',
  });
};

// A live clock, since the cases run git, whose timeout only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})("Git's history reads over its command line", (it) => {
  it.effect("reads a file's text at a revision as written, and none where the revision does not hold it", () => {
    return Effect.gen(function* () {
      const live = yield* Git.make;
      const root = yield* changelogRepository();

      const present = yield* live.fileAt(root, 'HEAD', 'CHANGELOG.md');
      const absent = yield* live.fileAt(root, 'HEAD', 'packages/widgets/CHANGELOG.md');

      assert.deepStrictEqual([present, absent], [Option.some('# @acme/widgets\n'), Option.none()]);
    });
  });

  it.effect('fails a file read at a revision the checkout does not have, rather than reading it as absent', () => {
    return Effect.gen(function* () {
      const live = yield* Git.make;
      const root = yield* changelogRepository();

      const failure = yield* live.fileAt(root, 'origin/missing', 'CHANGELOG.md').pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'GitCommandFailed');
      assert.include(failure.message, 'origin/missing');
    });
  });

  it.effect('finds the merge base of a revision, and names a revision the checkout does not have', () => {
    return Effect.gen(function* () {
      const live = yield* Git.make;
      const root = yield* changelogRepository();
      const head = yield* git(root, ['rev-parse', 'HEAD']);

      const found = yield* live.mergeBase(root, 'main');
      const failure = yield* live.mergeBase(root, 'origin/missing').pipe(Effect.flip);

      assert.strictEqual(found, head);
      assert.include(failure.message, '`origin/missing`');
      assert.include(failure.fix, 'fetch-depth: 0');
    });
  });

  it.effect('says a revision shares no history with the checkout when it has none in common', () => {
    return Effect.gen(function* () {
      const live = yield* Git.make;
      const root = yield* changelogRepository();

      yield* git(root, ['switch', '--quiet', '--orphan', 'unrelated']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Unrelated']);

      const failure = yield* live.mergeBase(root, 'main').pipe(Effect.flip);

      assert.include(failure.message, 'The checkout has no history in common with `main`');
    });
  });

  it.effect('lists the files changed since a commit', () => {
    return Effect.gen(function* () {
      const live = yield* Git.make;
      const root = yield* changelogRepository();
      const start = yield* git(root, ['rev-parse', 'HEAD']);

      yield* git(root, ['rm', '--quiet', 'CHANGELOG.md']);
      yield* git(root, ['commit', '--quiet', '--message', 'Drop']);

      const changed = yield* live.changedPaths(root, start);

      assert.deepStrictEqual(changed, ['CHANGELOG.md']);
    });
  });

  it.effect('finds the nearest matching tag, none in a checkout without one, and fails outside a checkout', () => {
    return Effect.gen(function* () {
      const live = yield* Git.make;
      const tagged = yield* changelogRepository();
      const untagged = yield* changelogRepository();
      const outside = yield* temporaryDirectory();

      yield* git(tagged, ['tag', 'widgets@1.0.0']);

      const found = yield* live.nearestTag(tagged, 'widgets@*');
      const none = yield* live.nearestTag(untagged, 'widgets@*');
      const failure = yield* live.nearestTag(outside, 'widgets@*').pipe(Effect.flip);

      assert.deepStrictEqual([found, none], [Option.some('widgets@1.0.0'), Option.none()]);
      assert.strictEqual(failure._tag, 'GitCommandFailed');
    });
  });

  it.effect('leaves out of the unchanged files those a person told git not to look at, which it never says changed', () => {
    return Effect.gen(function* () {
      const live = yield* Git.make;

      const root = yield* committedRepository({
        'assumed.txt': 'committed\n',
        'kept.txt': 'committed\n',
        'skipped.txt': 'committed\n',
      });

      yield* git(root, ['update-index', '--assume-unchanged', 'assumed.txt']);
      yield* git(root, ['update-index', '--skip-worktree', 'skipped.txt']);

      const unchanged = yield* live.unchangedFiles(root);

      assert.deepStrictEqual(unchanged, ['kept.txt']);
    });
  });

  it.effect.each<{
    readonly changed: readonly string[];
    readonly files: FileTree;
    readonly title: string;
    readonly unchanged: readonly string[];
  }>([
    {
      changed: [],
      files: {},
      title: 'with those of a clean submodule',
      unchanged: ['.gitmodules', 'CHANGELOG.md', 'vendor/lib/LICENSE'],
    },
    {
      changed: ['vendor/lib'],
      files: {
        'vendor/lib/lib.o': 'built\n',
      },
      title: 'with those of a submodule a build wrote a new file into',
      unchanged: ['.gitmodules', 'CHANGELOG.md', 'vendor/lib/LICENSE'],
    },
    {
      changed: ['vendor/lib'],
      files: {
        'vendor/lib/LICENSE': 'changed\n',
      },
      title: 'without those of a changed submodule, though its settings hide the change',
      unchanged: ['.gitmodules', 'CHANGELOG.md'],
    },
  ])('lists the unchanged files $title', ({ changed, files, unchanged }) => {
    return Effect.gen(function* () {
      const live = yield* Git.make;
      const root = yield* changelogRepository();

      const library = yield* committedRepository({
        LICENSE: 'committed\n',
      });

      yield* git(root, ['-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'add', library, 'vendor/lib']);
      yield* git(root, ['config', '--file', '.gitmodules', 'submodule.vendor/lib.ignore', 'dirty']);
      yield* git(root, ['add', '--all']);
      yield* git(root, ['commit', '--quiet', '--message', 'Add the library']);
      yield* writeFiles(root, files);

      const found = yield* live.unchangedFiles(root);
      const tree = yield* live.workingTree(root);

      assert.deepStrictEqual(Array.sort(found, String.Order), unchanged);
      assert.deepStrictEqual(tree.changed, changed);
    });
  });
});
