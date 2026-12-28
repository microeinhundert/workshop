import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option, PlatformError, String } from 'effect';

import { SessionState } from '#src/features/session/api/session-state.ts';
import { FOLDER_MODE } from '#src/features/session/api/state-entry.ts';
import { sweepSessions } from '#src/features/session/api/state-sweep.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { agedSession, callOf, copyWithSessions, withAroundFirstRename } from '#tests/helpers/session-sweep.ts';

layer(SESSION_STATE_LAYER)('The sweep of the session state, putting a folder back', (it) => {
  it.effect('puts back what it can where one entry cannot be, and keeps that one', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
      const call = callOf(root, 'resumed');
      yield* sessionState.write(call, 'aaa/entry', 'refused');
      yield* agedSession(30, `${kit}/resumed`);
      const writesBefore = sessionState.write(call, 'stop/check', 'blocked').pipe(Effect.orDie);
      const writesAfter = sessionState.write(call, 'aaa', 'a file').pipe(Effect.orDie);

      const sweeping = yield* withAroundFirstRename(fileSystem, writesBefore, writesAfter);
      yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, sweeping));

      const names = yield* fileSystem.readDirectory(kit);
      const aside = Array.difference(names, ['own', 'resumed']);

      const kept = yield* Effect.forEach(
        aside,
        (name) => {
          return fileSystem.readFileString(`${kit}/${name}/aaa/entry`);
        },
        {
          concurrency: 1,
        },
      );

      const touched = yield* sessionState.read(call, 'touches/one');
      const stopped = yield* sessionState.read(call, 'stop/check');

      assert.deepStrictEqual([touched, stopped], [Option.some('text'), Option.some('blocked')]);
      assert.deepStrictEqual(kept, ['refused']);
    }).pipe(withEnvironment({}));
  });

  it.effect('puts a symbolic link back as the link it is, even one that names nothing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const outside = yield* temporaryDirectory();
      const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
      yield* agedSession(30, `${kit}/resumed`);
      const linksBefore = fileSystem.symlink(`${outside}/missing`, `${kit}/resumed/linked`).pipe(Effect.orDie);

      const sweeping = yield* withAroundFirstRename(fileSystem, linksBefore, Effect.void);
      yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, sweeping));
      const target = yield* fileSystem.readLink(`${kit}/resumed/linked`);

      assert.strictEqual(target, `${outside}/missing`);
    }).pipe(withEnvironment({}));
  });

  it.effect('moves nothing through a symbolic link that stands in the place of the session’s folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const sessionState = yield* SessionState;
      const outside = yield* temporaryDirectory();
      const { kit, root } = yield* copyWithSessions(['own', 'resumed']);
      yield* agedSession(30, `${kit}/resumed`);
      const writesBefore = sessionState.write(callOf(root, 'resumed'), 'stop/check', 'blocked').pipe(Effect.orDie);

      const sweeping = yield* withAroundFirstRename(fileSystem, writesBefore, fileSystem.symlink(outside, `${kit}/resumed`).pipe(Effect.orDie));
      yield* sweepSessions(callOf(root, 'own')).pipe(Effect.provideService(FileSystem.FileSystem, sweeping));

      const moved = yield* fileSystem.readDirectory(outside);

      const kept = yield* fileSystem.readDirectory(kit, {
        recursive: true,
      });

      const entries = Array.filter(kept, (entry) => {
        return String.endsWith(entry, '/check') || String.endsWith(entry, '/one');
      });

      assert.deepStrictEqual(moved, []);
      assert.strictEqual(entries.length, 3);
    }).pipe(withEnvironment({}));
  });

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
