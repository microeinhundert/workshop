import { type Deadline, deadlineAfter, timeLeft } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Function, Match, Option, pipe, Predicate } from 'effect';

import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import type { FailMode } from '#src/features/hook/model/policy.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { stopChanges, stopDiffBase } from '#src/features/scoped-check/lib/check-scope.ts';
import { keepOutput, outputLog } from '#src/features/scoped-check/lib/output-log.ts';
import { commandsTime } from '#src/features/scoped-check/model/check-timeout.ts';
import { DIFF_BASE_PLACEHOLDER } from '#src/features/scoped-check/model/scoped-check-options.ts';
import type { Objection, StopInput } from '#src/features/session/lib/stop-check.ts';
import { type CheckResult, runCheckCommand } from '#src/features/stop-command/api/check-command.ts';
import { type CheckRun, failedObjection, interruptedObjection, missingFileObjection, unfinishedObjection, unfinishedReason } from '#src/features/stop-command/model/check-report.ts';
import { coversAny } from '#src/features/stop-command/model/covered-files.ts';
import { StopCommandFailed } from '#src/features/stop-command/model/stop-command-failures.ts';
import type { StopCommandOptions } from '#src/features/stop-command/model/stop-command-options.ts';
import { folderHolds } from '#src/shared/api/folder-files.ts';
import { fillPlaceholder } from '#src/shared/model/placeholder.ts';

/**
 * The command a stop runs in the folder: `run` with `{diff_base}` replaced by the diff base, when a covered file
 * changed since it; `fallbackRun` on the whole tree when no diff base is found; none when nothing covered changed.
 * Without a diff base or a fallback, the changes since `HEAD` are judged.
 */
const plannedCommand = Effect.fnUntraced(function* (root: string, options: StopCommandOptions, input: StopInput) {
  const base = yield* stopDiffBase(root, options.diffBase, input);

  if (Option.isNone(base) && Predicate.isNotUndefined(options.fallbackRun)) {
    return Option.some(options.fallbackRun);
  }

  const { commit, files } = yield* stopChanges(root, base);

  return pipe(options.run, fillPlaceholder(DIFF_BASE_PLACEHOLDER, commit), Option.liftPredicate(Function.constant(coversAny(options, files))));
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

  if (result.retried && Array.contains(options.retryOnExit, outcome.exitCode)) {
    return Option.some(interruptedObjection(run, outcome.exitCode));
  }

  return Option.some(failedObjection(run, outcome, options.output));
};

/**
 * A stop its command is judged for: when the command's time is up, and what one that has not ended then does to the
 * turn, by the Policy's fail mode.
 */
interface CommandStop {
  readonly deadline: Deadline;
  readonly failMode: FailMode;
  readonly input: StopInput;
}

/**
 * What a command that did not end in the time it had does: it is an objection like any other where the Policy fails
 * closed, and a failure, which lets the turn end, where it fails open.
 */
const outOfTime = (run: CheckRun, failMode: FailMode, had: Duration.Duration) => {
  return Match.value(failMode).pipe(
    Match.when('closed', () => {
      return Effect.succeedSome(unfinishedObjection(run, had));
    }),
    Match.when('open', () => {
      return Effect.fail(
        StopCommandFailed.make({
          message: unfinishedReason(run, had),
        }),
      );
    }),
    Match.exhaustive,
  );
};

/**
 * Runs the planned command until its time is up, keeps its full output while it fails (`keepOutput`), and judges how it
 * ended.
 */
const runPlanned = Effect.fnUntraced(function* (run: CheckRun, options: StopCommandOptions, { deadline, failMode, input }: CommandStop) {
  const had = yield* timeLeft(deadline);

  // A timeout of zero may start the command before it stops it.
  if (Duration.isZero(had)) {
    return yield* outOfTime(run, failMode, had);
  }

  const result = yield* runCheckCommand(run.root, {
    command: run.command,
    envSetup: Option.fromUndefinedOr(options.envSetup),
    retryOn: options.retryOnExit,
  }).pipe(Effect.timeoutOption(had));

  if (Option.isNone(result)) {
    return yield* outOfTime(run, failMode, had);
  }

  const { outcome } = result.value;
  yield* keepOutput(input, run, pipe(outcome.output, Option.liftPredicate(Function.constant(outcome.exitCode !== 0))));

  return outcomeObjection(run, result.value, options);
});

/**
 * Judges the planned command: a missing required file objects without running it; otherwise it runs.
 */
const judgeRun = Effect.fnUntraced(function* (run: CheckRun, options: StopCommandOptions, stop: CommandStop) {
  const required = options.require;

  if (Predicate.isNotUndefined(required) && !(yield* folderHolds(run.root, required.file))) {
    return Option.some(missingFileObjection(run, required));
  }

  return yield* runPlanned(run, options, stop);
});

/**
 * The `judge` of a stop command (P11) with the given options, for the Policy of the given entry: in the folder the
 * Policy works in (`PolicyRoot`), it runs the command when a file the options cover changed since the diff base, and
 * objects to a missing required file, a command that did not end in the entry's time (`commandsTime`) or was
 * interrupted on its retry too, or a failure, with its shortened output. A pass objects to nothing.
 */
export const judgeStopCommand = (options: StopCommandOptions, { failMode, id, timeout }: ConstructedEntry) => {
  return Effect.fnUntraced(function* (_touches: readonly unknown[], input: StopInput) {
    const deadline = yield* deadlineAfter(commandsTime(timeout));
    const { root } = yield* PolicyRoot;
    const command = yield* plannedCommand(root, options, input);

    if (Option.isNone(command)) {
      return Option.none<Objection>();
    }

    const log = yield* outputLog(id, input);

    return yield* judgeRun(
      {
        ...log,
        command: command.value,
        root,
      },
      options,
      {
        deadline,
        failMode,
        input,
      },
    );
  });
};
