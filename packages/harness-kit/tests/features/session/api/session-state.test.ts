import { assert, layer } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Number, Option, Order } from 'effect';

import { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * A call of the given session from the given folder.
 */
const callIn = (cwd: string, sessionId = 'session-1') => {
  return {
    cwd,
    sessionId: SessionIdSchema.make(sessionId),
  };
};

/**
 * A file system that reports every entry as owned by another user.
 */
const foreignOwnedFileSystem = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  return FileSystem.make({
    ...fileSystem,
    lstat: (path) => {
      return Effect.map(fileSystem.lstat(path), (info) => {
        return {
          ...info,
          uid: Option.map(info.uid, Number.increment),
        };
      });
    },
  });
});

/**
 * A repository with a branch checked out, in a temporary folder.
 */
const repository = temporaryDirectory({
  '.git/HEAD': 'ref: refs/heads/main\n',
});

/**
 * The names in a folder, sorted.
 */
const sortedNames = (names: readonly string[]) => {
  return Array.sort(names, Order.String);
};

layer(SESSION_STATE_LAYER)('SessionState', (it) => {
  it.effect('keeps state in `.git/harness-kit/<session>/` of the session’s working copy', () => {
    return Effect.gen(function* () {
      const root = yield* repository;
      const sessionState = yield* SessionState;
      const fileSystem = yield* FileSystem.FileSystem;
      const call = callIn(`${root}/src`);

      yield* sessionState.write(call, 'stop/lint', 'fingerprint');

      const folder = yield* sessionState.folder(call);
      const read = yield* sessionState.read(call, 'stop/lint');
      const onDisk = yield* fileSystem.readFileString(`${root}/.git/harness-kit/session-1/stop/lint`);

      assert.strictEqual(folder, `${root}/.git/harness-kit/session-1`);
      assert.deepStrictEqual(read, Option.some('fingerprint'));
      assert.strictEqual(onDisk, 'fingerprint');
    }).pipe(withEnvironment({}));
  });

  it.effect('places the state by CLAUDE_PROJECT_DIR before the call’s folder', () => {
    return Effect.gen(function* () {
      const project = yield* repository;
      const elsewhere = yield* temporaryDirectory();

      const folder = yield* SessionState.use((sessionState) => {
        return sessionState.folder(callIn(elsewhere));
      }).pipe(
        withEnvironment({
          CLAUDE_PROJECT_DIR: project,
        }),
      );

      assert.strictEqual(folder, `${project}/.git/harness-kit/session-1`);
    });
  });

  it.effect('falls back to `$TMPDIR/harness-kit/<root hash>/<session>/` outside a repository', () => {
    return Effect.gen(function* () {
      const temporary = yield* temporaryDirectory();
      const folder = yield* temporaryDirectory();
      const other = yield* temporaryDirectory();
      const sessionState = yield* SessionState;

      const environment = withEnvironment({
        TMPDIR: temporary,
      });

      yield* sessionState.write(callIn(folder), 'touches/a', 'touched').pipe(environment);

      const mine = yield* sessionState.folder(callIn(folder)).pipe(environment);
      const theirs = yield* sessionState.folder(callIn(other)).pipe(environment);
      const read = yield* sessionState.read(callIn(folder), 'touches/a').pipe(environment);

      assert.match(mine, new RegExp(`^${temporary}/harness-kit/[0-9a-f]{16}/session-1$`, 'u'));
      assert.notStrictEqual(mine, theirs);
      assert.deepStrictEqual(read, Option.some('touched'));
    });
  });

  it.effect('a session id with a path in it records nothing outside its own state folder', () => {
    return Effect.gen(function* () {
      const root = yield* repository;
      const sessionState = yield* SessionState;
      const fileSystem = yield* FileSystem.FileSystem;
      const call = callIn(root, '../../escaped');

      yield* sessionState.write(call, 'stop/lint', 'x');

      const folder = yield* sessionState.folder(call);
      const escaped = yield* fileSystem.exists(`${root}/escaped`);

      assert.strictEqual(folder, `${root}/.git/harness-kit/escaped`);
      assert.isFalse(escaped);
    }).pipe(withEnvironment({}));
  });

  it.effect('reads an entry never written as none, removes it quietly and lists no folder as empty', () => {
    return Effect.gen(function* () {
      const root = yield* repository;
      const sessionState = yield* SessionState;

      yield* sessionState.remove(callIn(root), 'stop/lint');

      const read = yield* sessionState.read(callIn(root), 'stop/lint');
      const listed = yield* sessionState.list(callIn(root), 'touches');

      assertNone(read);
      assert.deepStrictEqual(listed, []);
    }).pipe(withEnvironment({}));
  });

  it.effect('writes atomically, leaving no temporary file behind, and lists a folder’s files', () => {
    return Effect.gen(function* () {
      const root = yield* repository;
      const sessionState = yield* SessionState;
      const fileSystem = yield* FileSystem.FileSystem;
      const call = callIn(root);

      yield* sessionState.write(call, 'touches/b', 'second');
      yield* sessionState.write(call, 'touches/a', 'first');
      yield* sessionState.write(call, 'touches/a', 'first again');

      const session = yield* fileSystem.readDirectory(`${root}/.git/harness-kit/session-1`);
      const files = yield* fileSystem.readDirectory(`${root}/.git/harness-kit/session-1/touches`);
      const listed = yield* sessionState.list(call, 'touches');
      yield* sessionState.remove(call, 'touches/a');
      const afterRemoval = yield* sessionState.list(call, 'touches');

      assert.deepStrictEqual(session, ['touches']);
      assert.deepStrictEqual(sortedNames(files), ['a', 'b']);
      assert.deepStrictEqual(sortedNames(listed), ['first again', 'second']);
      assert.deepStrictEqual(afterRemoval, ['second']);
    }).pipe(withEnvironment({}));
  });

  it.effect('a planted symlink at a state file is no state, and nothing is written through it', () => {
    return Effect.gen(function* () {
      const root = yield* repository;

      const target = yield* temporaryDirectory({
        'target.txt': 'untouched',
      });

      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const call = callIn(root);

      yield* sessionState.write(call, 'stop/other', 'x');
      yield* fileSystem.symlink(`${target}/target.txt`, `${root}/.git/harness-kit/session-1/stop/lint`);

      const read = yield* Effect.flip(sessionState.read(call, 'stop/lint'));
      const written = yield* Effect.flip(sessionState.write(call, 'stop/lint', 'overwritten'));
      const targetText = yield* fileSystem.readFileString(`${target}/target.txt`);

      assert.strictEqual(read._tag, 'StateEntryRefused');
      assert.strictEqual(written._tag, 'StateEntryRefused');
      assert.include(written.message, 'symbolic link');
      assert.strictEqual(targetText, 'untouched');
    }).pipe(withEnvironment({}));
  });

  it.effect('refuses a state folder that is a planted symlink', () => {
    return Effect.gen(function* () {
      const root = yield* repository;
      const elsewhere = yield* temporaryDirectory();
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;

      yield* fileSystem.symlink(elsewhere, `${root}/.git/harness-kit`);

      const failure = yield* Effect.flip(sessionState.write(callIn(root), 'stop/lint', 'x'));
      const planted = yield* fileSystem.readDirectory(elsewhere);

      assert.strictEqual(failure._tag, 'StateEntryRefused');
      assert.deepStrictEqual(planted, []);
    }).pipe(withEnvironment({}));
  });

  it.effect('refuses state owned by another user', () => {
    return Effect.gen(function* () {
      const root = yield* repository;
      const fileSystem = yield* FileSystem.FileSystem;
      const foreign = yield* foreignOwnedFileSystem;

      yield* fileSystem.makeDirectory(`${root}/.git/harness-kit/session-1/stop`, {
        recursive: true,
      });
      yield* fileSystem.writeFileString(`${root}/.git/harness-kit/session-1/stop/lint`, 'theirs');

      const sessionState = yield* SessionState.make.pipe(Effect.provideService(FileSystem.FileSystem, foreign));
      const failure = yield* Effect.flip(sessionState.read(callIn(root), 'stop/lint'));

      assert.strictEqual(failure._tag, 'StateEntryRefused');
      assert.include(failure.message, 'owned by another user');
    }).pipe(withEnvironment({}));
  });
});
