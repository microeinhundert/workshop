import { assert, describe, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Number, Option, pipe, PlatformError, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { SessionState } from '#src/features/session/api/session-state.ts';
import { sweepSessions } from '#src/features/session/api/state-sweep.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { aged, agedSession, callOf, copyWithSessions, NOW } from '#tests/helpers/session-sweep.ts';

/**
 * A file system that runs the given effect before every rename and removal, as a call of another process that lands
 * between a sweep's listing and what it then does to a folder.
 */
const withBeforeChanges = (fileSystem: FileSystem.FileSystem, before: Effect.Effect<void>): FileSystem.FileSystem => {
  return FileSystem.FileSystem.of({
    ...fileSystem,
    remove: (entry, options) => {
      return Effect.andThen(before, fileSystem.remove(entry, options));
    },
    rename: (from, to) => {
      return Effect.andThen(before, fileSystem.rename(from, to));
    },
  });
};

/**
 * What appears at a path, by path.
 */
type Plantings = {
  readonly [Path in string]: Effect.Effect<void, PlatformError.PlatformError>;
};

/**
 * A file system that runs the given effect for a path just before the first call that moves something to it (a rename,
 * a link or a folder made there), as a session of another process that writes an entry between a sweep's check and its
 * move.
 */
const withEntriesAppearing = (fileSystem: FileSystem.FileSystem, appearing: Plantings): FileSystem.FileSystem => {
  /**
   * Plants what the given path is to see before something is moved to it.
   */
  const before = (target: string) => {
    return Effect.suspend(() => {
      return appearing[target] ?? Effect.void;
    });
  };

  return FileSystem.FileSystem.of({
    ...fileSystem,
    link: (from, to) => {
      return Effect.andThen(before(to), fileSystem.link(from, to));
    },
    makeDirectory: (entry, options) => {
      return Effect.andThen(before(entry), fileSystem.makeDirectory(entry, options));
    },
    rename: (from, to) => {
      return Effect.andThen(before(to), fileSystem.rename(from, to));
    },
  });
};

/**
 * A file system that cannot remove an entry whose path holds the given text, and counts in the given cell the most
 * removals that ran at once.
 */
const withRemovals = (
  fileSystem: FileSystem.FileSystem,
  unremovable: string,
  running: Ref.Ref<{
    readonly most: number;
    readonly now: number;
  }>,
): FileSystem.FileSystem => {
  return FileSystem.FileSystem.of({
    ...fileSystem,
    remove: (entry, options) => {
      if (pipe(entry, String.includes(unremovable))) {
        return Effect.fail(
          PlatformError.systemError({
            _tag: 'Unknown',
            method: 'remove',
            module: 'FileSystem',
          }),
        );
      }

      const started = Ref.update(running, ({ most, now }) => {
        return {
          most: Number.max(most, now + 1),
          now: now + 1,
        };
      });

      const ended = Ref.update(running, ({ most, now }) => {
        return {
          most,
          now: now - 1,
        };
      });

      return Effect.andThen(started, Effect.ensuring(fileSystem.remove(entry, options), ended));
    },
  });
};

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

  describe('beside other calls', () => {
    it.effect('keeps the state of a session that writes again between the listing and the removal, with what it held before', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const sessionState = yield* SessionState;
        const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
        yield* agedSession(30, `${kit}/resumed`);

        const resumes = yield* sessionState.write(callOf(root, 'resumed'), 'stop/check', 'blocked').pipe(Effect.orDie, Effect.cached);

        const removed = yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, withBeforeChanges(fileSystem, resumes)));
        const left = yield* fileSystem.readDirectory(kit);
        const before = yield* sessionState.read(callOf(root, 'resumed'), 'touches/one');
        const since = yield* sessionState.read(callOf(root, 'resumed'), 'stop/check');

        assert.strictEqual(removed, 0);
        assert.deepStrictEqual(Array.sort(left, String.Order), ['own', 'resumed']);
        assert.deepStrictEqual(before, Option.some('text'));
        assert.deepStrictEqual(since, Option.some('blocked'));
      }).pipe(withEnvironment({}));
    });

    it.effect('keeps what a session writes into its folder between the check and the move back, and does not fail', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const sessionState = yield* SessionState;
        const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
        yield* agedSession(30, `${kit}/resumed`);

        /**
         * The entry of the session that resumed meanwhile.
         */
        const plant = Effect.gen(function* () {
          yield* fileSystem.makeDirectory(`${kit}/resumed/touches`, {
            recursive: true,
          });

          yield* fileSystem.writeFileString(`${kit}/resumed/touches/one`, 'newer');
        });

        const appearing = {
          [`${kit}/resumed`]: plant,
        };

        const resumes = yield* sessionState.write(callOf(root, 'resumed'), 'stop/check', 'blocked').pipe(Effect.orDie, Effect.cached);

        const removed = yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, withBeforeChanges(withEntriesAppearing(fileSystem, appearing), resumes)));

        const one = yield* sessionState.read(callOf(root, 'resumed'), 'touches/one');
        const since = yield* sessionState.read(callOf(root, 'resumed'), 'stop/check');

        assert.strictEqual(removed, 0);
        assert.deepStrictEqual(one, Option.some('newer'));
        assert.deepStrictEqual(since, Option.some('blocked'));
      }).pipe(withEnvironment({}));
    });

    it.effect('keeps a file a session writes between the check and the move of the old one, never overwriting it', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const sessionState = yield* SessionState;
        const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
        yield* agedSession(30, `${kit}/resumed`);

        const resumes = yield* sessionState.write(callOf(root, 'resumed'), 'stop/check', 'blocked').pipe(Effect.orDie, Effect.cached);

        const appearing = {
          [`${kit}/resumed/touches/one`]: fileSystem.writeFileString(`${kit}/resumed/touches/one`, 'newer'),
          [`${kit}/resumed/touches`]: fileSystem.makeDirectory(`${kit}/resumed/touches`),
          [`${kit}/resumed`]: fileSystem.makeDirectory(`${kit}/resumed`),
        };

        const removed = yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, withBeforeChanges(withEntriesAppearing(fileSystem, appearing), resumes)));

        const one = yield* sessionState.read(callOf(root, 'resumed'), 'touches/one');
        const since = yield* sessionState.read(callOf(root, 'resumed'), 'stop/check');

        assert.strictEqual(removed, 0);
        assert.deepStrictEqual(one, Option.some('newer'));
        assert.deepStrictEqual(since, Option.some('blocked'));
      }).pipe(withEnvironment({}));
    });

    it.effect('removes the other stale sessions, one at a time, where one of them cannot be removed', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const { kit, root } = yield* copyWithSessions(['own', 'stuck', 'stale-a', 'stale-b']);
        yield* agedSession(30, `${kit}/stuck`);
        yield* agedSession(20, `${kit}/stale-a`);
        yield* agedSession(20, `${kit}/stale-b`);

        const running = yield* Ref.make({
          most: 0,
          now: 0,
        });

        const removed = yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, withRemovals(fileSystem, 'stuck', running)));
        const left = yield* fileSystem.readDirectory(kit);
        const { most } = yield* Ref.get(running);

        const sessions = Array.filter(left, (name) => {
          return !pipe(name, String.startsWith('stuck'));
        });

        assert.strictEqual(removed, 2);
        assert.deepStrictEqual(sessions, ['own']);
        assert.strictEqual(most, 1);
      }).pipe(withEnvironment({}));
    });

    it.effect('removes each stale session once where two sweeps run at once, and neither fails', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const { kit, root } = yield* copyWithSessions(['own', 'other', 'stale-a', 'stale-b', 'stale-c']);
        yield* agedSession(20, `${kit}/stale-a`);
        yield* agedSession(20, `${kit}/stale-b`);
        yield* agedSession(20, `${kit}/stale-c`);

        const removed = yield* Effect.all([sweepSessions(callOf(root, 'own')), sweepSessions(callOf(root, 'other'))], {
          concurrency: 'unbounded',
        });

        const left = yield* fileSystem.readDirectory(kit);

        assert.strictEqual(Number.sumAll(removed), 3);
        assert.deepStrictEqual(Array.sort(left, String.Order), ['other', 'own']);
      }).pipe(withEnvironment({}));
    });
  });
});
