import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Number, Option, PlatformError, Ref, String } from 'effect';

import { SessionState } from '#src/features/session/api/session-state.ts';
import { FOLDER_MODE } from '#src/features/session/api/state-entry.ts';
import { sweepSessions } from '#src/features/session/api/state-sweep.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { agedSession, callOf, copyWithSessions } from '#tests/helpers/session-sweep.ts';

/**
 * A file system that runs the given effects around its first rename, which is the one that sets a folder aside: the
 * first before it, as a session that writes after the sweep's listing, the second after it, as a session that makes a
 * new folder while the old one is set aside.
 */
const withAroundFirstRename = Effect.fn('withAroundFirstRename')(function* (fileSystem: FileSystem.FileSystem, before: Effect.Effect<void>, after: Effect.Effect<void>) {
  const renames = yield* Ref.make(0);

  const around: FileSystem.FileSystem = {
    ...fileSystem,
    rename: Effect.fnUntraced(function* (from, to) {
      const count = yield* Ref.getAndUpdate(renames, Number.increment);

      if (count > 0) {
        return yield* fileSystem.rename(from, to);
      }

      yield* before;
      yield* fileSystem.rename(from, to);
      yield* after;
    }),
  };

  return around;
});

layer(SESSION_STATE_LAYER)('The sweep of the session state, putting a folder back', (it) => {
  it.effect('puts a folder set aside back into the folder its session made meanwhile, keeping what that holds and what the old one held', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
      yield* agedSession(30, `${kit}/resumed`);
      const call = callOf(root, 'resumed');
      const writesBefore = sessionState.write(call, 'stop/check', 'blocked').pipe(Effect.orDie);

      const newer = sessionState.write(call, 'touches/one', 'newer').pipe(Effect.andThen(sessionState.write(call, 'fresh/entry', 'x')), Effect.orDie);

      const sweeping = yield* withAroundFirstRename(fileSystem, writesBefore, newer);
      const removed = yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, sweeping));
      const left = yield* fileSystem.readDirectory(kit);
      const touched = yield* sessionState.read(call, 'touches/one');
      const stopped = yield* sessionState.read(call, 'stop/check');
      const fresh = yield* sessionState.read(call, 'fresh/entry');

      assert.strictEqual(removed, 0);
      assert.deepStrictEqual(Array.sort(left, String.Order), ['own', 'resumed']);
      assert.deepStrictEqual([touched, stopped, fresh], [Option.some('newer'), Option.some('blocked'), Option.some('x')]);
    }).pipe(withEnvironment({}));
  });

  it.effect('puts the folders back owner-only, as every state folder is made', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
      yield* agedSession(30, `${kit}/resumed`);
      const call = callOf(root, 'resumed');
      const writesBefore = sessionState.write(call, 'stop/check', 'blocked').pipe(Effect.orDie);

      const sweeping = yield* withAroundFirstRename(fileSystem, writesBefore, Effect.void);
      yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, sweeping));

      const modes = yield* Effect.forEach(
        [`${kit}/resumed`, `${kit}/resumed/stop`],
        (folder) => {
          return Effect.map(fileSystem.stat(folder), (info) => {
            return info.mode & 0o777;
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(modes, [FOLDER_MODE, FOLDER_MODE]);
    }).pipe(withEnvironment({}));
  });

  it.effect('puts the entries back by renaming where the file system refuses links', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
      yield* agedSession(30, `${kit}/resumed`);
      const call = callOf(root, 'resumed');
      const writesBefore = sessionState.write(call, 'stop/check', 'blocked').pipe(Effect.orDie);

      const around = yield* withAroundFirstRename(fileSystem, writesBefore, Effect.void);

      const noLinks: FileSystem.FileSystem = {
        ...around,
        link: (from, to) => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'PermissionDenied',
              description: `links are refused: ${from}`,
              method: 'link',
              module: 'FileSystem',
              pathOrDescriptor: to,
            }),
          );
        },
      };

      yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, noLinks));
      const stopped = yield* sessionState.read(call, 'stop/check');

      assert.deepStrictEqual(stopped, Option.some('blocked'));
    }).pipe(withEnvironment({}));
  });
});
