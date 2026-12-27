import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Path, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { GitRefused } from '#src/shared/lib/git-failures.ts';
import { changedPaths, commitCount, headCommit, ignoredPaths, isIgnored, mergeBase, originUrl, verifyCommit } from '#src/shared/lib/working-copy.ts';
import { git, hermeticGit } from '#tests/helpers/hermetic-git.ts';
import { printingSpawner } from '#tests/helpers/printing-spawner.ts';
import { temporaryDirectory } from '#tests/helpers/temporary-directory.ts';
import { DEADLINE, repository } from '#tests/helpers/working-copy-repository.ts';

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('WorkingCopy', (it) => {
  it.effect('originUrl gives the origin remote as configured, whatever the machine’s own git configuration rewrites, and none where there is none', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const read = hermeticGit(originUrl(root, DEADLINE));

      const before = yield* read;
      yield* git(root, ['remote', 'add', 'origin', 'git@github.com:acme/widgets.git']);
      const after = yield* read;

      assert.deepStrictEqual(before, Option.none());
      assert.deepStrictEqual(after, Option.some('git@github.com:acme/widgets.git'));
    });
  });

  it.effect('head gives the commit checked out, and fails before the first commit', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      const expected = yield* git(root, ['rev-parse', 'HEAD']);
      const empty = yield* temporaryDirectory();
      yield* git(empty, ['init', '--quiet']);

      const commit = yield* headCommit(root, DEADLINE);
      const failure = yield* Effect.flip(headCommit(empty, DEADLINE));

      assert.strictEqual(commit, expected);
      assert.strictEqual(failure.reason._tag, 'GitRefused');
    });
  });

  it.effect('verifyCommit gives the commit a ref names, and none for a ref that names none', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      const expected = yield* git(root, ['rev-parse', 'HEAD']);

      const named = yield* verifyCommit(root, 'main', DEADLINE);
      const unknown = yield* verifyCommit(root, 'origin/missing', DEADLINE);

      assert.deepStrictEqual(named, Option.some(expected));
      assert.deepStrictEqual(unknown, Option.none());
    });
  });

  it.effect('commitCount gives how many commits a range has, and fails for a revision the repository lacks', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      yield* git(root, ['switch', '--quiet', '--create', 'topic']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'First']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Second']);

      const beyond = yield* commitCount(root, ['main..topic'], DEADLINE);
      const none = yield* commitCount(root, ['topic', '--not', '--branches'], DEADLINE);
      const failure = yield* Effect.flip(commitCount(root, ['main..missing'], DEADLINE));

      assert.deepStrictEqual([beyond, none], [2, 0]);
      assert.strictEqual(failure.reason._tag, 'GitRefused');
    });
  });

  it.effect.each([
    {
      printed: '0x10',
    },
    {
      printed: '1e3',
    },
    {
      printed: 'git-wrapper 2.1\n3',
    },
    {
      printed: '',
    },
  ])('commitCount fails for a git that exits 0 and prints "$printed", which is no count, naming what it printed', ({ printed }) => {
    return Effect.gen(function* () {
      const failure = yield* commitCount('/work', ['main..topic'], DEADLINE).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner(printed)), Effect.flip);

      assert.include(failure.message, 'git rev-list --count main..topic in /work');
      assert.include(failure.message, `"${printed}"`);
      assert.instanceOf(failure.reason, GitRefused);
      assert.strictEqual(failure.reason.exitCode, 0);
    });
  });

  it.effect('verifyCommit gives the commit of a branch whose name starts with a dash', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      const expected = yield* git(root, ['rev-parse', 'HEAD']);
      yield* git(root, ['update-ref', 'refs/heads/--all', 'HEAD']);

      const named = yield* verifyCommit(root, '--all', DEADLINE);

      assert.deepStrictEqual(named, Option.some(expected));
    });
  });

  it.effect('mergeBase gives the fork point, none for histories with no commit in common, and a failure for a revision the repository lacks', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      const first = yield* git(root, ['rev-parse', 'HEAD']);

      yield* git(root, ['switch', '--quiet', '--create', 'topic']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Topic']);

      const forked = yield* mergeBase(root, 'main', DEADLINE);

      yield* git(root, ['switch', '--quiet', '--orphan', 'unrelated']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Unrelated']);

      const unrelated = yield* mergeBase(root, 'main', DEADLINE);
      const failure = yield* Effect.flip(mergeBase(root, 'origin/missing', DEADLINE));

      assert.deepStrictEqual(forked, Option.some(first));
      assert.deepStrictEqual(unrelated, Option.none());
      assert.strictEqual(failure.reason._tag, 'GitRefused');
      assert.include(failure.message, 'git merge-base --end-of-options origin/missing HEAD');
    });
  });

  it.effect('mergeBase takes a revision that starts with a dash for a revision the repository lacks, never for an option', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      const failure = yield* Effect.flip(mergeBase(root, '--independent', DEADLINE));

      assert.strictEqual(failure.reason._tag, 'GitRefused');
      assert.include(failure.message, 'Not a valid object name --independent');
    });
  });

  it.effect('changedPaths lists the paths between two commits exactly, a name with a space and a rename as both its paths', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* repository();
      const start = yield* git(root, ['rev-parse', 'HEAD']);

      yield* fileSystem.makeDirectory(path.join(root, 'docs'));
      yield* fileSystem.writeFileString(path.join(root, 'docs', 'a b.md'), 'two words\n');
      yield* git(root, ['mv', 'README.md', 'docs/README.md']);
      yield* git(root, ['add', '--all']);
      yield* git(root, ['commit', '--quiet', '--message', 'Move the readme']);

      const all = yield* changedPaths(
        root,
        {
          base: start,
          to: 'HEAD',
        },
        DEADLINE,
      );

      const followed = yield* changedPaths(
        root,
        {
          base: start,
          followRenames: true,
          to: 'HEAD',
        },
        DEADLINE,
      );

      assert.sameMembers([...all], ['README.md', 'docs/README.md', 'docs/a b.md']);
      assert.sameMembers([...followed], ['docs/README.md', 'docs/a b.md']);
    });
  });

  it.effect('changedPaths takes a base that starts with a dash for a revision the repository lacks, never for an option', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const failure = yield* Effect.flip(
        changedPaths(
          root,
          {
            base: '--cached',
          },
          DEADLINE,
        ),
      );

      assert.strictEqual(failure.reason._tag, 'GitRefused');
      assert.include(failure.message, '--cached');
    });
  });

  it.effect('changedPaths compares with the working tree when no commit is given, relative to the folder it runs in when asked', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* repository();

      yield* fileSystem.makeDirectory(path.join(root, 'docs'));
      yield* fileSystem.writeFileString(path.join(root, 'docs', 'guide.md'), 'guide\n');
      yield* git(root, ['add', '--all']);
      yield* git(root, ['commit', '--quiet', '--message', 'Add the guide']);
      yield* fileSystem.writeFileString(path.join(root, 'docs', 'guide.md'), 'changed\n');
      yield* fileSystem.writeFileString(path.join(root, 'README.md'), '# Changed\n');

      const fromRoot = yield* changedPaths(
        root,
        {
          base: 'HEAD',
        },
        DEADLINE,
      );

      const fromDocs = yield* changedPaths(
        path.join(root, 'docs'),
        {
          base: 'HEAD',
          relative: true,
        },
        DEADLINE,
      );

      assert.sameMembers([...fromRoot], ['README.md', 'docs/guide.md']);
      assert.deepStrictEqual(fromDocs, ['guide.md']);
    });
  });

  it.effect('isIgnored tells an ignored path from one that is not, and fails outside a working copy', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* repository();
      const outside = yield* temporaryDirectory();

      yield* fileSystem.writeFileString(path.join(root, '.gitignore'), 'dist/\n');

      const ignored = yield* isIgnored(root, 'dist/out.js', DEADLINE);
      const tracked = yield* isIgnored(root, 'README.md', DEADLINE);
      const failure = yield* Effect.flip(isIgnored(outside, 'README.md', DEADLINE));

      assert.isTrue(ignored);
      assert.isFalse(tracked);
      assert.strictEqual(failure.reason._tag, 'GitRefused');
    });
  });

  it.effect('ignoredPaths gives the ignored ones among some paths as they are written: a quoted name, one in a repository of its own, and none where git ignores none', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* repository();
      const clone = path.join(root, 'dist/clone');
      yield* fileSystem.writeFileString(path.join(root, '.gitignore'), 'dist/\n*.log\n');
      yield* fileSystem.makeDirectory(clone, {
        recursive: true,
      });
      yield* git(clone, ['init', '--quiet']);
      yield* fileSystem.writeFileString(path.join(clone, 'out.js'), '');

      const ignored = yield* ignoredPaths(root, ['README.md', 'dist/clone/out.js', 'a "b"\tc\n.log', ' .log'], DEADLINE);
      const none = yield* ignoredPaths(root, ['README.md'], DEADLINE);
      const nothing = yield* ignoredPaths(root, [], DEADLINE);

      assert.deepStrictEqual([ignored, none, nothing], [['dist/clone/out.js', 'a "b"\tc\n.log', ' .log'], [], []]);
    });
  });

  it.effect('ignoredPaths takes more paths than a command line holds, and fails in the words of git outside a working copy', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* repository();
      const outside = yield* temporaryDirectory();
      yield* fileSystem.writeFileString(path.join(root, '.gitignore'), '*.log\n');

      const paths = Array.makeBy(20_000, (index) => {
        return `${String.repeat('long/', 20)}${index}.log`;
      });

      const ignored = yield* ignoredPaths(root, paths, DEADLINE);
      const failure = yield* Effect.flip(ignoredPaths(outside, paths, DEADLINE));

      assert.deepStrictEqual(ignored, paths);
      assert.strictEqual(failure.reason._tag, 'GitRefused');
      assert.include(failure.message, 'git check-ignore --stdin -z');
      assert.include(failure.message, 'not a git repository');
    });
  });
});
