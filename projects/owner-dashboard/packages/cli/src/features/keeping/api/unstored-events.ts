import { absentWhenMissing, randomToken, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path, type Predicate } from 'effect';

import type { CallId, SessionId } from '#src/features/keeping/model/hook-call.ts';
import { dashboardFolder } from '#src/shared/api/dashboard-folder.ts';

/**
 * Where a session keeps what it has not told the Dashboard.
 */
const folderOf = Effect.fnUntraced(function* (session: SessionId) {
  const path = yield* Path.Path;
  const folder = yield* dashboardFolder;

  return path.join(folder, 'unstored', session);
});

/**
 * Something the owner would see, and the call that did it.
 */
interface Unstored {
  /**
   * None where the harness does not say which call it was.
   */
  readonly call: Option.Option<CallId>;
  readonly events: readonly string[];
  readonly session: SessionId;
}

/**
 * Keeps what a call did until the session has stored it. Everything that happened has a file of its own, which is
 * written once and then only removed: the calls of a session, of its subagents and the end of a turn meet, and a
 * file that was written again could bring back what another process had taken.
 */
export const keepUnstored = Effect.fn('keepUnstored')(function* ({ call, events, session }: Unstored) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* folderOf(session);

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });

  const name = Option.isSome(call) ? call.value : yield* randomToken;

  // The folder of the session is listed while others write, so a half-written file must never stand in it.
  yield* Effect.forEach(
    events,
    (event, index) => {
      return writeFileAtomic(path.join(folder, `${name}-${index}`), event, {
        directory: path.dirname(folder),
      });
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );
});

/**
 * The files of what a session has not stored.
 */
const filesOf = Effect.fnUntraced(function* (session: SessionId) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* folderOf(session);
  const names = yield* absentWhenMissing(fileSystem.readDirectory(folder));

  return Array.map(Option.getOrElse(names, Array.empty<string>), (name) => {
    return path.join(folder, name);
  });
});

/**
 * Reads one event and forgets it; none where another process was faster.
 */
const takeEvent = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const event = yield* absentWhenMissing(fileSystem.readFileString(file));

  yield* fileSystem.remove(file, {
    force: true,
  });

  return event;
});

/**
 * Gives what a session has not stored, each event once, and forgets it. It takes the files it has read and nothing
 * else, so what happens meanwhile is kept for the next time.
 */
export const takeUnstored = Effect.fn('takeUnstored')(function* (session: SessionId) {
  const files = yield* filesOf(session);

  const events = yield* Effect.forEach(files, takeEvent, {
    concurrency: 'unbounded',
  });

  return Array.dedupe(Array.getSomes(events));
});

/**
 * Forgets one event where it is told.
 */
const forgetTold = Effect.fnUntraced(function* (file: string, isTold: Predicate.Predicate<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const event = yield* absentWhenMissing(fileSystem.readFileString(file));

  if (Option.exists(event, isTold)) {
    yield* fileSystem.remove(file, {
      force: true,
    });
  }
});

/**
 * Forgets what a session has stored, and keeps the rest.
 */
export const forgetUnstored = Effect.fn('forgetUnstored')(function* (session: SessionId, isTold: Predicate.Predicate<string>) {
  const files = yield* filesOf(session);

  yield* Effect.forEach(
    files,
    (file) => {
      return forgetTold(file, isTold);
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );
});
