import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Path, String } from 'effect';
import { TestClock } from 'effect/testing';

import { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { sweepSessions } from '#src/features/session/api/state-sweep.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A call of the given session from the given folder.
 */
const callOf = (cwd: string, session: string) => {
  return {
    cwd,
    sessionId: SessionIdSchema.make(session),
  };
};

/**
 * The moment the cases run at, in epoch milliseconds (2026-06-01), which lies before every time the file system gives
 * an entry by itself.
 */
const NOW = 1_780_272_000_000;

/**
 * Sets the modification time of the given paths the given number of days before {@link NOW}.
 */
const aged = Effect.fn('aged')(function* (days: number, paths: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const then = Duration.toSeconds(Duration.millis(NOW - Duration.toMillis(Duration.days(days))));

  yield* Effect.forEach(
    paths,
    (entry) => {
      return fileSystem.utimes(entry, then, then);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * A working copy whose state holds an entry of each of the given sessions; its root and the kit's folder in its git
 * dir.
 */
const copyWithSessions = Effect.fn('copyWithSessions')(function* (sessions: readonly string[]) {
  const path = yield* Path.Path;
  const sessionState = yield* SessionState;
  yield* TestClock.setTime(NOW);

  const root = yield* temporaryDirectory({
    '.git/HEAD': 'ref: refs/heads/main\n',
  });

  yield* Effect.forEach(
    sessions,
    (session) => {
      return sessionState.write(callOf(root, session), 'touches/one', 'text');
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return {
    kit: path.join(root, '.git', 'harness-kit'),
    root,
  };
});

/**
 * The folder of a session's state with everything directly in it.
 */
const folderAndEntries = Effect.fn('folderAndEntries')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* fileSystem.readDirectory(folder);

  return [
    folder,
    ...Array.map(names, (name) => {
      return path.join(folder, name);
    }),
  ];
});

/**
 * Sets the modification time of a session's folder and of everything directly in it the given number of days before
 * {@link NOW}.
 */
const agedSession = Effect.fn('agedSession')(function* (days: number, folder: string) {
  const entries = yield* folderAndEntries(folder);

  yield* aged(days, entries);
});

layer(SESSION_STATE_LAYER)('The sweep of the session state', (it) => {
  it.effect('removes the state of another session nothing wrote for 14 days and keeps one written since', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { kit, root } = yield* copyWithSessions(['own', 'stale', 'fresh', 'entry-written']);

      yield* agedSession(15, `${kit}/stale`);
      yield* agedSession(13, `${kit}/fresh`);
      yield* aged(15, [`${kit}/entry-written`]);

      const removed = yield* sweepSessions(callOf(root, 'own'));
      const left = yield* fileSystem.readDirectory(kit);

      assert.strictEqual(removed, 1);
      assert.deepStrictEqual(Array.sort(left, String.Order), ['entry-written', 'fresh', 'own']);
    }).pipe(withEnvironment({}));
  });

  it.effect("keeps the call's own session and the marks every session shares, however old", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const { kit, root } = yield* copyWithSessions(['own']);

      yield* sessionState.claim(`${root}/.git`, 'session-start-checked/lint');
      yield* agedSession(90, `${kit}/own`);
      yield* agedSession(90, `${kit}/session-start-checked`);

      const removed = yield* sweepSessions(callOf(root, 'own'));
      const left = yield* fileSystem.readDirectory(kit);

      assert.strictEqual(removed, 0);
      assert.deepStrictEqual(Array.sort(left, String.Order), ['own', 'session-start-checked']);
    }).pipe(withEnvironment({}));
  });

  it.effect('leaves a symbolic link and a file among the sessions alone, and never removes what a link inside a stale session names', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { kit, root } = yield* copyWithSessions(['own', 'stale']);

      const outside = yield* temporaryDirectory({
        'kept/file.txt': 'kept',
      });

      yield* fileSystem.symlink(`${outside}/kept`, `${kit}/linked`);
      yield* fileSystem.symlink(`${outside}/kept`, `${kit}/stale/touches/inside`);
      yield* fileSystem.writeFileString(`${kit}/codegraph-build.log.1`, 'log');
      yield* aged(30, [`${outside}/kept`, `${outside}/kept/file.txt`, `${kit}/codegraph-build.log.1`]);
      yield* agedSession(30, `${kit}/stale`);

      const removed = yield* sweepSessions(callOf(root, 'own'));
      const left = yield* fileSystem.readDirectory(kit);
      const kept = yield* fileSystem.readFileString(`${outside}/kept/file.txt`);

      assert.strictEqual(removed, 1);
      assert.deepStrictEqual(Array.sort(left, String.Order), ['codegraph-build.log.1', 'linked', 'own']);
      assert.strictEqual(kept, 'kept');
    }).pipe(withEnvironment({}));
  });

  it.effect('removes nothing where the session has no state yet', () => {
    return Effect.gen(function* () {
      yield* TestClock.setTime(NOW);

      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
      });

      const removed = yield* sweepSessions(callOf(root, 'own'));

      assert.strictEqual(removed, 0);
    }).pipe(withEnvironment({}));
  });
});
