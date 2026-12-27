import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Number, Path, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';

/**
 * A call of the given session from the given folder.
 */
export const callOf = (cwd: string, session: string) => {
  return {
    cwd,
    sessionId: SessionIdSchema.make(session),
  };
};

/**
 * The moment the cases run at, in epoch milliseconds (2026-06-01), which lies before every time the file system gives
 * an entry by itself.
 */
export const NOW = 1_780_272_000_000;

/**
 * Sets the modification time of the given paths the given number of days before {@link NOW}.
 */
export const aged = Effect.fn('aged')(function* (days: number, paths: readonly string[]) {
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
export const copyWithSessions = Effect.fn('copyWithSessions')(function* (sessions: readonly string[]) {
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
 * A file system that runs the given effects around its first rename, which is the one that sets a folder aside: the
 * first before it, as a session that writes after the sweep's listing, the second after it, as a session that makes a
 * new folder while the old one is set aside.
 */
export const withAroundFirstRename = Effect.fn('withAroundFirstRename')(function* (fileSystem: FileSystem.FileSystem, before: Effect.Effect<void>, after: Effect.Effect<void>) {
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

/**
 * Sets the modification time of a session's folder and of everything directly in it the given number of days before
 * {@link NOW}.
 */
export const agedSession = Effect.fn('agedSession')(function* (days: number, folder: string) {
  const entries = yield* folderAndEntries(folder);

  yield* aged(days, entries);
});
