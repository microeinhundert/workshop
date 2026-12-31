import { absentWhenMissing, randomToken, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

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
 * Keeps what a call did until the session has stored it. Every call has a file of
 * its own, since those of a session and of its subagents end at the same time.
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
  yield* writeFileAtomic(path.join(folder, name), Array.join(events, '\n'), {
    directory: path.dirname(folder),
  });
});

/**
 * Reads what one call did and forgets it; none where another process was faster.
 */
const takeCall = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* absentWhenMissing(fileSystem.readFileString(file));

  yield* fileSystem.remove(file, {
    force: true,
  });

  return text;
});

/**
 * Gives what a session has not stored, each event once, and forgets it. It takes the calls it has read and nothing
 * else, so one that ends meanwhile is kept for the next time.
 */
export const takeUnstored = Effect.fn('takeUnstored')(function* (session: SessionId) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* folderOf(session);
  const calls = yield* absentWhenMissing(fileSystem.readDirectory(folder));

  const texts = yield* Effect.forEach(
    Option.getOrElse(calls, Array.empty<string>),
    (call) => {
      return takeCall(path.join(folder, call));
    },
    {
      concurrency: 'unbounded',
    },
  );

  return pipe(
    Array.getSomes(texts),
    Array.flatMap((text) => {
      return String.split(text, '\n');
    }),
    Array.dedupe,
  );
});
