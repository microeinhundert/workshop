import { Array, Effect, FileSystem, Option, Stream } from 'effect';

import { changedSince, diffBaseCommit, repositoryHead } from '#src/features/scoped-check/api/change-scope.ts';
import type { DiffBase } from '#src/features/scoped-check/model/scoped-check-options.ts';
import { sessionStartTime, START_LINES } from '#src/features/scoped-check/model/transcript-start-time.ts';
import type { StopInput } from '#src/features/session/lib/stop-check.ts';

/**
 * When the stop's session started, from the first lines of its transcript, streamed so that a long transcript is not
 * read whole; none when the transcript cannot be read or does not tell.
 */
const transcriptStart = Effect.fnUntraced(function* (input: StopInput) {
  const fileSystem = yield* FileSystem.FileSystem;

  const lines = yield* fileSystem.stream(input.transcriptPath).pipe(Stream.decodeText, Stream.splitLines, Stream.take(START_LINES), Stream.runCollect, Effect.orElseSucceed(Array.empty<string>));

  return sessionStartTime(lines);
});

/**
 * The diff base of a stop: the commit the first of the given ways finds in the folder, `session-start` read from the
 * stop's transcript; none when no way finds one.
 */
export const stopDiffBase = Effect.fnUntraced(function* (root: string, bases: readonly DiffBase[], input: StopInput) {
  const start = yield* transcriptStart(input);

  return yield* diffBaseCommit(root, bases, start);
});

/**
 * What a stop check judges: the commit the changes are counted from, and the changed files.
 */
interface StopChanges {
  readonly commit: string;
  /**
   * The files changed since the commit, relative to the folder: committed, uncommitted and untracked.
   */
  readonly files: readonly string[];
}

/**
 * The changes a stop check judges in the folder: those since the diff base, or since `HEAD` where none was found.
 */
export const stopChanges = Effect.fnUntraced(function* (root: string, base: Option.Option<string>) {
  const commit = Option.isSome(base) ? base.value : yield* repositoryHead(root);
  const files = yield* changedSince(root, commit);

  const changes: StopChanges = {
    commit,
    files,
  };

  return changes;
});
