import { Array, Effect, FileSystem, Function, Option, Path, pipe, Predicate, Stream, String } from 'effect';

import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import type { Objection, StopInput } from '#src/features/session/lib/stop-check.ts';
import { stateName } from '#src/features/session/model/state-name.ts';
import { changedSince, diffBaseCommit, repositoryHead } from '#src/features/stop-command/api/change-scope.ts';
import { type CheckResult, runCheckCommand } from '#src/features/stop-command/api/check-command.ts';
import { type CheckRun, failedObjection, interruptedObjection, missingFileObjection } from '#src/features/stop-command/model/check-report.ts';
import { sessionStartTime, START_LINES } from '#src/features/stop-command/model/session-start.ts';
import { DEFAULT_DIFF_BASES, DIFF_BASE_PLACEHOLDER, outputBounds, type StopCommandOptions } from '#src/features/stop-command/model/stop-command-options.ts';
import { existsWhenReadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { matchesAnyGlob } from '#src/shared/model/glob-match.ts';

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
 * Whether the changes since a commit hold a file the options cover: any change without `whenChanged`.
 */
const coveredChange = Effect.fnUntraced(function* (root: string, commit: string, options: StopCommandOptions) {
  const changed = yield* changedSince(root, commit);
  const covered = Predicate.isUndefined(options.whenChanged) ? changed : Array.filter(changed, matchesAnyGlob(options.whenChanged));

  return Array.isReadonlyArrayNonEmpty(covered);
});

/**
 * The command a stop runs in the folder: `run` with `{diff_base}` replaced by the diff base, when a covered file
 * changed since it; `fallbackRun` on the whole tree when no diff base is found; none when nothing covered changed.
 * Without a diff base or a fallback, the changes since `HEAD` are judged.
 */
const plannedCommand = Effect.fnUntraced(function* (root: string, options: StopCommandOptions, input: StopInput) {
  const start = yield* transcriptStart(input);
  const base = yield* diffBaseCommit(root, options.diffBase ?? DEFAULT_DIFF_BASES, start);

  if (Option.isNone(base) && Predicate.isNotUndefined(options.fallbackRun)) {
    return Option.some(options.fallbackRun);
  }

  const commit = Option.isSome(base) ? base.value : yield* repositoryHead(root);
  const covered = yield* coveredChange(root, commit, options);

  return pipe(options.run, String.replaceAll(DIFF_BASE_PLACEHOLDER, commit), Option.liftPredicate(Function.constant(covered)));
});

/**
 * The session state entry that holds a stop command's last full output.
 */
const logEntry = (id: PolicyId) => {
  return `stop-output/${stateName(id)}.log`;
};

/**
 * Whether a folder lacks a file.
 */
const lacks = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const found = yield* existsWhenReadable(fileSystem.exists(path.join(root, file)));

  return !found;
});

/**
 * What a run of a stop command objects to: nothing after a pass, the interruption after a retry that was interrupted
 * too, else the failure with its shortened output.
 */
const outcomeObjection = (run: CheckRun, result: CheckResult, options: StopCommandOptions) => {
  const { outcome } = result;

  if (outcome.exitCode === 0) {
    return Option.none<Objection>();
  }

  if (result.retried && Array.contains(options.retryOnExit ?? [], outcome.exitCode)) {
    return Option.some(interruptedObjection(run, outcome.exitCode));
  }

  return Option.some(failedObjection(run, outcome, outputBounds(options)));
};

/**
 * Runs the planned command, keeps its full output in the session state while it fails, and judges how it ended.
 */
const runPlanned = Effect.fnUntraced(function* (run: CheckRun, options: StopCommandOptions, input: StopInput) {
  const sessionState = yield* SessionState;

  const result = yield* runCheckCommand(run.root, {
    command: run.command,
    envSetup: Option.fromUndefinedOr(options.envSetup),
    retryOn: options.retryOnExit ?? [],
  });

  yield* result.outcome.exitCode === 0 ? sessionState.remove(input, run.logName) : sessionState.write(input, run.logName, result.outcome.output);

  return outcomeObjection(run, result, options);
});

/**
 * Judges the planned command: a missing required file objects without running it; otherwise it runs.
 */
const judgeRun = Effect.fnUntraced(function* (run: CheckRun, options: StopCommandOptions, input: StopInput) {
  const required = options.require;

  if (Predicate.isNotUndefined(required) && (yield* lacks(run.root, required.file))) {
    return Option.some(missingFileObjection(run, required));
  }

  return yield* runPlanned(run, options, input);
});

/**
 * The `judge` of a stop command (P11) with the given options, for the Policy of the given id: in the folder the Policy
 * works in (`PolicyRoot`), it runs the command when a file the options cover changed since the diff base, and objects
 * to a missing required file, a command interrupted on its retry too, or a failure, with its shortened output. A pass
 * objects to nothing.
 */
export const judgeStopCommand = (options: StopCommandOptions, id: PolicyId) => {
  return Effect.fnUntraced(function* (_touches: readonly unknown[], input: StopInput) {
    const { root } = yield* PolicyRoot;
    const sessionState = yield* SessionState;
    const command = yield* plannedCommand(root, options, input);

    if (Option.isNone(command)) {
      return Option.none<Objection>();
    }

    const folder = yield* sessionState.folder(input);

    return yield* judgeRun(
      {
        command: command.value,
        log: `${folder}/${logEntry(id)}`,
        logName: logEntry(id),
        root,
      },
      options,
      input,
    );
  });
};
