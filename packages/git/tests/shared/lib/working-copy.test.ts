import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Option, Path } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { GitFailed, GitRefused } from '#src/shared/lib/git-failures.ts';
import { changedPaths, gitFind, gitRead, gitRun, gitStdout, gitText, headCommit, isIgnored, mergeBase, originUrl, verifyCommit } from '#src/shared/lib/working-copy.ts';

/**
 * How long a read gets in a case that expects an answer.
 */
const DEADLINE = Duration.seconds(20);

/**
 * A repository whose branch `main` holds one commit that adds `README.md`.
 */
const repository = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* temporaryDirectory();

  yield* git(root, ['init', '--quiet']);
  yield* fileSystem.writeFileString(path.join(root, 'README.md'), '# Widgets\n');
  yield* git(root, ['add', '--all']);
  yield* git(root, ['commit', '--quiet', '--message', 'Add the readme']);

  return root;
});

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('WorkingCopy', (it) => {
  it.effect('run gives the exit code and outputs of a git that refuses, without failing', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const ran = yield* gitRun(root, ['rev-parse', '--verify', 'no-such-ref'], DEADLINE);

      assert.notStrictEqual(ran.exitCode, ChildProcessSpawner.ExitCode(0));
      assert.include(ran.stderr, 'fatal');
    });
  });

  it.effect('run reads with no optional locks and no credential prompt', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const ran = yield* gitRun(root, ['-c', 'alias.environment=!env', 'environment'], DEADLINE);

      assert.include(ran.stdout, 'GIT_OPTIONAL_LOCKS=0');
      assert.include(ran.stdout, 'GIT_TERMINAL_PROMPT=0');
    });
  });

  it.effect('run fails as timed out, naming the deadline, when git outlasts it', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const failure = yield* Effect.flip(gitRun(root, ['rev-parse', 'HEAD'], Duration.zero));

      assert.instanceOf(failure, GitFailed);
      assert.strictEqual(failure.reason._tag, 'ProcessTimedOut');
      assert.include(failure.message, 'took longer than 0');
    });
  });

  it.effect('run fails as not started when the folder does not exist', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const failure = yield* Effect.flip(gitRun(`${root}/missing`, ['rev-parse', 'HEAD'], DEADLINE));

      assert.strictEqual(failure.reason._tag, 'ProcessNotStarted');
      assert.deepStrictEqual(failure.args, ['rev-parse', 'HEAD']);
      assert.strictEqual(failure.folder, `${root}/missing`);
    });
  });

  it.effect('text gives the trimmed output, and stdout the output as written', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      const expected = yield* git(root, ['rev-parse', 'HEAD']);

      const trimmed = yield* gitText(root, ['rev-parse', 'HEAD'], DEADLINE);
      const written = yield* gitStdout(root, ['rev-parse', 'HEAD'], DEADLINE);

      assert.strictEqual(trimmed, expected);
      assert.strictEqual(written, `${expected}\n`);
    });
  });

  it.effect('text fails with the command, the folder and git’s message, and a refusal that names the exit code, outside a repository', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const failure = yield* Effect.flip(gitText(folder, ['rev-parse', 'HEAD'], DEADLINE));

      assert.include(failure.message, `git rev-parse HEAD in ${folder}: exit 128`);
      assert.include(failure.message, 'not a git repository');
      assert.instanceOf(failure.reason, GitRefused);
      assert.strictEqual(failure.reason.exitCode, 128);
      assert.include(failure.reason.stderr, 'not a git repository');
    });
  });

  it.effect('read gives the output without its final line break, and none for a git that exits with an error', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const answered = yield* gitRead(root, ['rev-parse', '--abbrev-ref', 'HEAD'], DEADLINE);
      const refused = yield* gitRead(root, ['rev-parse', '--verify', 'no-such-ref'], DEADLINE);

      assert.deepStrictEqual(answered, Option.some('main'));
      assert.deepStrictEqual(refused, Option.none());
    });
  });

  it.effect('gitFind gives the output of a git that exits 0, none for exit code 1, and fails for any other exit code', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      const outside = yield* temporaryDirectory();
      const expected = yield* git(root, ['rev-parse', 'HEAD']);

      const found = yield* gitFind(root, ['rev-parse', '--verify', '--quiet', 'HEAD'], DEADLINE);
      const absent = yield* gitFind(root, ['rev-parse', '--verify', '--quiet', 'no-such-ref'], DEADLINE);
      const failure = yield* Effect.flip(gitFind(outside, ['rev-parse', '--verify', '--quiet', 'HEAD'], DEADLINE));

      assert.deepStrictEqual(found, Option.some(expected));
      assert.deepStrictEqual(absent, Option.none());
      assert.instanceOf(failure.reason, GitRefused);
      assert.strictEqual(failure.reason.exitCode, 128);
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
      assert.include(failure.message, 'git merge-base origin/missing HEAD');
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

  it.effect('originUrl gives the origin remote, and none where there is none', () => {
    return Effect.gen(function* () {
      const root = yield* repository();

      const before = yield* originUrl(root, DEADLINE);
      yield* git(root, ['remote', 'add', 'origin', 'https://example.com/acme/widgets.git']);
      const after = yield* originUrl(root, DEADLINE);

      assert.deepStrictEqual(before, Option.none());
      assert.deepStrictEqual(after, Option.some('https://example.com/acme/widgets.git'));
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
});
