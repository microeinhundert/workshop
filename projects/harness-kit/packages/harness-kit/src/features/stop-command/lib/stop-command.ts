import { Array, Effect, Function, Option, pipe, Predicate, String } from 'effect';

import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { stopChanges, stopDiffBase } from '#src/features/scoped-check/lib/check-scope.ts';
import { keepOutput, outputLog } from '#src/features/scoped-check/lib/output-log.ts';
import { DEFAULT_DIFF_BASES, DIFF_BASE_PLACEHOLDER } from '#src/features/scoped-check/model/scoped-check-options.ts';
import type { Objection, StopInput } from '#src/features/session/lib/stop-check.ts';
import { type CheckResult, runCheckCommand } from '#src/features/stop-command/api/check-command.ts';
import { type CheckRun, failedObjection, interruptedObjection, missingFileObjection } from '#src/features/stop-command/model/check-report.ts';
import { coversAny } from '#src/features/stop-command/model/covered-files.ts';
import { outputBounds, type StopCommandOptions } from '#src/features/stop-command/model/stop-command-options.ts';
import { folderHolds } from '#src/shared/api/folder-files.ts';

/**
 * The command a stop runs in the folder: `run` with `{diff_base}` replaced by the diff base, when a covered file
 * changed since it; `fallbackRun` on the whole tree when no diff base is found; none when nothing covered changed.
 * Without a diff base or a fallback, the changes since `HEAD` are judged.
 */
const plannedCommand = Effect.fnUntraced(function* (root: string, options: StopCommandOptions, input: StopInput) {
  const base = yield* stopDiffBase(root, options.diffBase ?? DEFAULT_DIFF_BASES, input);

  if (Option.isNone(base) && Predicate.isNotUndefined(options.fallbackRun)) {
    return Option.some(options.fallbackRun);
  }

  const { commit, files } = yield* stopChanges(root, base);

  return pipe(options.run, String.replaceAll(DIFF_BASE_PLACEHOLDER, commit), Option.liftPredicate(Function.constant(coversAny(options, files))));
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
 * Runs the planned command, keeps its full output while it fails (`keepOutput`), and judges how it ended.
 */
const runPlanned = Effect.fnUntraced(function* (run: CheckRun, options: StopCommandOptions, input: StopInput) {
  const result = yield* runCheckCommand(run.root, {
    command: run.command,
    envSetup: Option.fromUndefinedOr(options.envSetup),
    retryOn: options.retryOnExit ?? [],
  });

  yield* keepOutput(input, run, pipe(result.outcome.output, Option.liftPredicate(Function.constant(result.outcome.exitCode !== 0))));

  return outcomeObjection(run, result, options);
});

/**
 * Judges the planned command: a missing required file objects without running it; otherwise it runs.
 */
const judgeRun = Effect.fnUntraced(function* (run: CheckRun, options: StopCommandOptions, input: StopInput) {
  const required = options.require;

  if (Predicate.isNotUndefined(required) && !(yield* folderHolds(run.root, required.file))) {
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
      input,
    );
  });
};
