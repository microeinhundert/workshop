import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Array, Cause, Duration, Effect, FileSystem, Number, Option, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { SessionState } from '#src/features/session/api/session-state.ts';
import { sweepSessions } from '#src/features/session/api/state-sweep.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { agedSession, callOf, copyWithSessions, NOW, withAroundFirstRename } from '#tests/helpers/session-sweep.ts';

/**
 * A file system on which a sweep ends, as at its time limit, once it has moved the given number of entries back.
 */
const stoppedAfterEntries = Effect.fn('stoppedAfterEntries')(function* (fileSystem: FileSystem.FileSystem, entries: number) {
  const links = yield* Ref.make(0);

  const stopping: FileSystem.FileSystem = {
    ...fileSystem,
    link: Effect.fnUntraced(function* (from, to) {
      const count = yield* Ref.getAndUpdate(links, Number.increment);

      if (count === entries) {
        return yield* Effect.interrupt;
      }

      yield* fileSystem.link(from, to);
    }),
  };

  return stopping;
});

/**
 * The folders beside the sessions' own that a stopped sweep left.
 */
const leftBehind = Effect.fn('leftBehind')(function* (kit: string, sessions: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const names = yield* fileSystem.readDirectory(kit);

  return Array.difference(names, sessions);
});

layer(SESSION_STATE_LAYER)('The sweep of the session state after one that was stopped', (it) => {
  it.effect.each([
    {
      entries: 0,
      later: Duration.minutes(2),
      when: 'before its first entry, two minutes later',
    },
    {
      entries: 1,
      later: Duration.minutes(2),
      when: 'after its first entry, two minutes later',
    },
    {
      entries: 0,
      later: Duration.days(20),
      when: 'before its first entry, and only after 20 days',
    },
    {
      entries: 1,
      later: Duration.days(20),
      when: 'after its first entry, and only after 20 days',
    },
  ])('finishes putting a folder back that was stopped $when', ({ entries, later }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
      yield* agedSession(30, `${kit}/resumed`);
      const call = callOf(root, 'resumed');
      const writesBefore = sessionState.write(call, 'stop/check', 'blocked').pipe(Effect.orDie);

      const around = yield* withAroundFirstRename(fileSystem, writesBefore, Effect.void);
      const stopping = yield* stoppedAfterEntries(around, entries);
      const stopped = yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, stopping), Effect.sandbox, Effect.flip);
      const left = yield* leftBehind(kit, ['own', 'resumed']);

      yield* Effect.forEach(
        left,
        (name) => {
          return agedSession(0, `${kit}/${name}`);
        },
        {
          concurrency: 1,
        },
      );

      yield* TestClock.adjust(later);
      const removed = yield* sweepSessions(callOf(root, 'own'));
      const names = yield* fileSystem.readDirectory(kit);
      const touched = yield* sessionState.read(call, 'touches/one');
      const check = yield* sessionState.read(call, 'stop/check');

      assert.isTrue(Cause.hasInterruptsOnly(stopped));
      assert.strictEqual(left.length, 1);
      assert.deepStrictEqual([touched, check], [Option.some('text'), Option.some('blocked')]);
      assert.deepStrictEqual(Array.sort(names, String.Order), ['own', 'resumed']);
      assert.strictEqual(removed, 0);
    }).pipe(withEnvironment({}));
  });

  it.effect('finishes a removal, and puts nothing of what it left back', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { kit, root } = yield* copyWithSessions(['own', 'stale']);
      yield* fileSystem.writeFileString(`${kit}/stale/entry`, 'text');
      yield* agedSession(30, `${kit}/stale`);

      const stopping: FileSystem.FileSystem = {
        ...fileSystem,
        remove: Effect.fnUntraced(function* (folder) {
          yield* fileSystem.remove(`${folder}/entry`);

          return yield* Effect.interrupt;
        }),
      };

      const stopped = yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, stopping), Effect.sandbox, Effect.flip);
      const left = yield* leftBehind(kit, ['own']);
      yield* TestClock.adjust(Duration.minutes(2));
      const removed = yield* sweepSessions(callOf(root, 'own'));
      const names = yield* fileSystem.readDirectory(kit);

      assert.isTrue(Cause.hasInterruptsOnly(stopped));
      assert.strictEqual(left.length, 1);
      assert.deepStrictEqual(names, ['own']);
      assert.strictEqual(removed, 1);
    }).pipe(withEnvironment({}));
  });

  it.effect('takes on a folder named with a time more than a minute ahead, as after the clock was set back', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
      yield* agedSession(30, `${kit}/resumed`);
      yield* fileSystem.rename(`${kit}/resumed`, `${kit}/resumed.swept-${NOW + Duration.toMillis(Duration.hours(1))}-token`);

      const removed = yield* sweepSessions(callOf(root, 'own'));

      assert.strictEqual(removed, 1);
    }).pipe(withEnvironment({}));
  });

  it.effect.each([
    {
      left: `resumed.swept-${NOW - Duration.toMillis(Duration.seconds(59))}-token`,
      what: 'set aside',
    },
    {
      left: `resumed.removing-${NOW - Duration.toMillis(Duration.seconds(59))}-token`,
      what: 'being removed',
    },
  ])('leaves a folder $what to the sweep that took it within the last minute, and takes it on after', ({ left }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
      yield* agedSession(30, `${kit}/resumed`);
      yield* fileSystem.rename(`${kit}/resumed`, `${kit}/${left}`);

      const removed = yield* sweepSessions(callOf(root, 'own'));
      const within = yield* fileSystem.readDirectory(kit);
      yield* TestClock.adjust(Duration.seconds(1));
      const removedLater = yield* sweepSessions(callOf(root, 'own'));
      const after = yield* fileSystem.readDirectory(kit);

      assert.deepStrictEqual([removed, removedLater], [0, 1]);
      assert.deepStrictEqual(Array.sort(within, String.Order), ['own', left]);
      assert.deepStrictEqual(after, ['own']);
    }).pipe(withEnvironment({}));
  });
});
