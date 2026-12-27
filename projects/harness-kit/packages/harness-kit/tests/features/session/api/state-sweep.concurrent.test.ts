import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Number, String } from 'effect';

import { SessionState } from '#src/features/session/api/session-state.ts';
import { sweepSessions } from '#src/features/session/api/state-sweep.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { agedSession, callOf, copyWithSessions, NOW } from '#tests/helpers/session-sweep.ts';

/**
 * A file system that runs the given effect within every removal of a folder, once the removal has listed what the
 * folder holds. As Node's own recursive removal, it then takes an entry that is gone for one it has removed.
 */
const withinRemovals = (fileSystem: FileSystem.FileSystem, within: Effect.Effect<unknown>): FileSystem.FileSystem => {
  return FileSystem.FileSystem.of({
    ...fileSystem,
    remove: Effect.fnUntraced(function* (folder) {
      const names = yield* fileSystem.readDirectory(folder);
      yield* within;

      const entries = Array.map(names, (name) => {
        return `${folder}/${name}`;
      });

      yield* Effect.forEach(
        [...entries, folder],
        (entry) => {
          return fileSystem.remove(entry, {
            force: true,
            recursive: true,
          });
        },
        {
          concurrency: 1,
          discard: true,
        },
      );
    }),
  });
};

layer(SESSION_STATE_LAYER)('The sweep of the session state beside another sweep', (it) => {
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

  it.effect('leaves a folder to the sweep that is removing it, which counts its session once', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const { kit, root } = yield* copyWithSessions(['own', 'other', 'stale']);
      yield* agedSession(20, `${kit}/stale`);

      const other = yield* sessionState.sweep(callOf(root, 'other')).pipe(Effect.orDie, Effect.cached);

      const removed = yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, withinRemovals(fileSystem, other)));
      const removedByOther = yield* other;
      const left = yield* fileSystem.readDirectory(kit);

      assert.deepStrictEqual([removed, removedByOther], [1, 0]);
      assert.deepStrictEqual(Array.sort(left, String.Order), ['other', 'own']);
    }).pipe(withEnvironment({}));
  });

  it.effect.each([
    {
      aside: `stale.swept-${NOW - Duration.toMillis(Duration.hours(1))}-token`,
      named: 'with the time it was set aside',
    },
    {
      aside: 'stale.swept-token',
      named: 'without a time',
    },
  ])('removes a folder that a sweep which never ended set aside, named $named', ({ aside }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { kit, root } = yield* copyWithSessions(['own', 'stale']);
      yield* agedSession(20, `${kit}/stale`);
      yield* fileSystem.rename(`${kit}/stale`, `${kit}/${aside}`);

      const removed = yield* sweepSessions(callOf(root, 'own'));
      const left = yield* fileSystem.readDirectory(kit);

      assert.strictEqual(removed, 1);
      assert.deepStrictEqual(left, ['own']);
    }).pipe(withEnvironment({}));
  });
});
