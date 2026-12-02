import { Effect, type Exit, MutableRef, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import type { TrackerSettings } from '#src/features/tracker/model/tracker-settings.ts';
import { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';
import { recordingTracker, type TrackerAnswers } from '#tests/helpers/fake-tracker.ts';
import { runHarnessKitOnTracker } from '#tests/helpers/harness-kit-run.ts';

/**
 * The exit code the command line's teardown ends the process with for the given outcome.
 */
const exitCodeOf = (exit: Exit.Exit<unknown, unknown>) => {
  const code = MutableRef.make(-1);

  failClosedTeardown(exit, (chosen) => {
    MutableRef.set(code, chosen);
  });

  return MutableRef.get(code);
};

/**
 * Reads what the command line printed on one stream: one text per print.
 */
const decodePrinted = Schema.decodeUnknownEffect(Schema.Array(Schema.String));

/**
 * Runs `harness-kit tracker` with the given arguments on a fake tracker with the given answers and settings: the exit
 * code the process would end with, what it printed on standard output and standard error, and the calls the tracker
 * received, in their order.
 */
export const runTrackerWith = Effect.fn('runTrackerWith')(function* (settings: TrackerSettings, answers: TrackerAnswers, args: readonly string[]) {
  const fake = yield* recordingTracker(answers);

  const exit = yield* Effect.exit(
    runHarnessKitOnTracker(
      {
        settings,
        tracker: fake.tracker,
      },
      ['tracker', ...args],
    ),
  );

  return {
    calls: yield* fake.calls,
    exitCode: exitCodeOf(exit),
    stderr: yield* Effect.flatMap(TestConsole.errorLines, decodePrinted),
    stdout: yield* Effect.flatMap(TestConsole.logLines, decodePrinted),
  };
});

/**
 * Runs `harness-kit tracker` with the given arguments on a fake tracker with the given answers and no settings.
 */
export const runTracker = (answers: TrackerAnswers, args: readonly string[]) => {
  return runTrackerWith({}, answers, args);
};
