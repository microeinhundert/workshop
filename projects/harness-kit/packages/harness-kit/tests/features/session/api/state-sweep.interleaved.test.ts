import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Latch, Option, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { SessionState } from '#src/features/session/api/session-state.ts';
import { sweepSessions } from '#src/features/session/api/state-sweep.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { agedSession, callOf, copyWithSessions, withAroundFirstRename } from '#tests/helpers/session-sweep.ts';

/**
 * What two sweeps that meet over one session wait for from each other: the second has listed the session's folder, the
 * first has made the folder anew, the second has taken that one, and the first has ended.
 */
const makeMeeting = Effect.all(
  {
    ended: Latch.make(),
    listed: Latch.make(),
    made: Latch.make(),
    taken: Latch.make(),
  },
  {
    concurrency: 1,
  },
);

layer(SESSION_STATE_LAYER)('The sweep of the session state, between the steps of other calls', (it) => {
  it.effect('loses nothing where another sweep takes the folder it moves the entries into, and a later sweep puts them back', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const { kit, root } = yield* copyWithSessions(['own', 'other', 'resumed']);
      yield* agedSession(30, `${kit}/resumed`);
      const call = callOf(root, 'resumed');
      const { ended, listed, made, taken } = yield* makeMeeting;

      const second = yield* withAroundFirstRename(fileSystem, Effect.andThen(listed.open, made.await), Effect.andThen(taken.open, ended.await));
      const other = yield* sweepSessions(callOf(root, 'other')).pipe(Effect.provideService(FileSystem.FileSystem, second), Effect.forkChild);
      yield* listed.await;

      const writesBefore = sessionState.write(call, 'stop/check', 'blocked').pipe(Effect.orDie);
      const around = yield* withAroundFirstRename(fileSystem, writesBefore, Effect.void);

      const first: FileSystem.FileSystem = {
        ...around,
        makeDirectory: Effect.fnUntraced(function* (folder, options) {
          yield* fileSystem.makeDirectory(folder, options);

          if (folder === `${kit}/resumed`) {
            yield* made.open;
            yield* taken.await;
          }
        }),
      };

      const removed = yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, first));
      yield* ended.open;
      const removedByOther = yield* Fiber.join(other);
      yield* TestClock.adjust(Duration.minutes(2));
      const removedLater = yield* sweepSessions(callOf(root, 'own'));

      const left = yield* fileSystem.readDirectory(kit);
      const touched = yield* sessionState.read(call, 'touches/one');
      const stopped = yield* sessionState.read(call, 'stop/check');

      assert.deepStrictEqual([touched, stopped], [Option.some('text'), Option.some('blocked')]);
      assert.deepStrictEqual(Array.sort(left, String.Order), ['other', 'own', 'resumed']);
      assert.deepStrictEqual([removed, removedByOther, removedLater], [0, 0, 0]);
    }).pipe(withEnvironment({}));
  });

  it.effect('never replaces what a session writes anew after another sweep took the folder the entries move into', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
      yield* agedSession(30, `${kit}/resumed`);
      const call = callOf(root, 'resumed');
      const writesBefore = sessionState.write(call, 'stop/check', 'first').pipe(Effect.orDie);
      const around = yield* withAroundFirstRename(fileSystem, writesBefore, Effect.void);

      const sweeping: FileSystem.FileSystem = {
        ...around,
        link: Effect.fnUntraced(function* (from, to) {
          if (to === `${kit}/resumed/stop/check`) {
            yield* fileSystem.rename(`${kit}/resumed`, `${kit}/taken`);
          }

          yield* fileSystem.link(from, to);
        }),
        rename: Effect.fnUntraced(function* (from, to) {
          if (to === `${kit}/resumed/stop/check`) {
            yield* sessionState.write(call, 'stop/check', 'second').pipe(Effect.orDie);
          }

          yield* around.rename(from, to);
        }),
      };

      yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, sweeping));
      const written = yield* sessionState.read(call, 'stop/check');

      if (Option.isNone(written)) {
        yield* sessionState.write(call, 'stop/check', 'second');
      }

      yield* TestClock.adjust(Duration.minutes(2));
      yield* sweepSessions(callOf(root, 'own'));
      const stopped = yield* sessionState.read(call, 'stop/check');

      assert.deepStrictEqual(stopped, Option.some('second'));
    }).pipe(withEnvironment({}));
  });

  it.effect('keeps an entry that appears in the folder set aside after it was listed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
      yield* agedSession(30, `${kit}/resumed`);
      const call = callOf(root, 'resumed');
      const writesBefore = sessionState.write(call, 'stop/check', 'blocked').pipe(Effect.orDie);
      const around = yield* withAroundFirstRename(fileSystem, writesBefore, Effect.void);

      const sweeping: FileSystem.FileSystem = {
        ...around,
        link: Effect.fnUntraced(function* (from, to) {
          yield* fileSystem.link(from, to);

          if (String.endsWith(from, '/stop/check')) {
            yield* fileSystem.writeFileString(`${from}-late`, 'late');
          }
        }),
      };

      yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, sweeping));
      yield* TestClock.adjust(Duration.minutes(2));
      yield* sweepSessions(callOf(root, 'own'));
      const late = yield* fileSystem.readFileString(`${kit}/resumed/stop/check-late`);

      assert.strictEqual(late, 'late');
    }).pipe(withEnvironment({}));
  });

  it.effect('leaves a folder in its place whose session wrote it since the listing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const { kit, root } = yield* copyWithSessions(['own', 'resumed', 'stale']);
      yield* agedSession(30, `${kit}/resumed`);
      yield* agedSession(40, `${kit}/stale`);
      const writes = sessionState.write(callOf(root, 'resumed'), 'stop/check', 'blocked').pipe(Effect.orDie);
      const moved = yield* Ref.make<readonly string[]>([]);

      const sweeping: FileSystem.FileSystem = {
        ...fileSystem,
        remove: Effect.fnUntraced(function* (entry, options) {
          yield* writes;
          yield* fileSystem.remove(entry, options);
        }),
        rename: Effect.fnUntraced(function* (from, to) {
          yield* Ref.update(moved, Array.append(from));
          yield* fileSystem.rename(from, to);
        }),
      };

      const removed = yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, sweeping));
      const taken = yield* Ref.get(moved);

      assert.strictEqual(removed, 1);
      assert.isFalse(Array.contains(taken, `${kit}/resumed`));
    }).pipe(withEnvironment({}));
  });
});
