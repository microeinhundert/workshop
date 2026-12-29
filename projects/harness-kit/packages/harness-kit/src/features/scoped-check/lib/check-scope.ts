import { Array, Effect, FileSystem, Option, pipe, Stream } from 'effect';

import { changedSince, diffBaseCommit, repositoryHead } from '#src/features/scoped-check/api/change-scope.ts';
import type { DiffBase } from '#src/features/scoped-check/model/scoped-check-options.ts';
import { sessionStartTime, START_LINES } from '#src/features/scoped-check/model/transcript-start-time.ts';
import { type StopInput, stoppingTranscript } from '#src/features/session/lib/stop-check.ts';

/**
 * When the agent of a transcript started, from its first lines, streamed so that a long
 * transcript is not read whole; none when the transcript cannot be read or does not tell.
 */
const transcriptStart = Effect.fnUntraced(function* (transcript: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const lines = yield* fileSystem.stream(transcript).pipe(Stream.decodeText, Stream.splitLines, Stream.take(START_LINES), Stream.runCollect, Effect.orElseSucceed(Array.empty<string>));

  return sessionStartTime(lines);
});

/**
 * The diff base of a stop: the commit the first of the given ways finds in the folder,
 * `session-start` read from the transcript of the agent that stops (`stoppingTranscript`), so
 * that a subagent answers for no commit from before it started; none when no way finds one.
 */
export const stopDiffBase = Effect.fnUntraced(function* (root: string, bases: readonly DiffBase[], input: StopInput) {
  const start = yield* pipe(stoppingTranscript(input), Option.map(transcriptStart), Effect.transposeOption, Effect.map(Option.flatten));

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
