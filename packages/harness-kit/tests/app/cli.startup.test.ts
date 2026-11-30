import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Console, Duration, Effect, Function, Tuple } from 'effect';

import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { NO_PUSH_CONFIG } from '#tests/helpers/config-modules.ts';

/**
 * The longest a warm `PreToolUse` hook may take, from starting Node to its exit; Claude Code waits for it before every
 * tool call.
 */
const STARTUP_BUDGET = Duration.millis(200);

/**
 * The measured runs after the warm-up; the fastest counts, so one run slowed by something outside the suite does not fail
 * the budget. The package's other suites do not compete: this one runs alone after them (`TIMING_SUITES` in vite.config.ts).
 */
const MEASURED_RUNS = 5;

/**
 * The median of the given durations, the slower middle one for an even count.
 */
const median = (durations: readonly Duration.Duration[]) => {
  const sorted = Array.sort(durations, Duration.Order);

  return sorted[Math.floor(sorted.length / 2)] ?? Duration.infinity;
};

/**
 * A run's duration as the suite prints it: in milliseconds, to one decimal.
 */
const inMillis = (duration: Duration.Duration) => {
  return `${Duration.toMillis(duration).toFixed(1)} ms`;
};

/**
 * One `PreToolUse` run of the bundled bin in the given project, with how long it took: it loads the project's
 * `harness.config.ts`, which imports the kit and its Effect, and runs its Policy.
 */
const timedHook = (project: string) => {
  return Effect.timed(runBundledBinIn(project, ['hook', 'PreToolUse'], hookPayload('PreToolUse')));
};

// A live clock, since the runs are timed on it.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Bundled bin startup', (it) => {
  it.effect(`answers a warm PreToolUse hook configured in TypeScript within ${Duration.format(STARTUP_BUDGET)}`, () => {
    return Effect.gen(function* () {
      const project = yield* configProject({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      yield* timedHook(project);

      const runs = yield* Effect.forEach(Array.range(1, MEASURED_RUNS), Function.constant(timedHook(project)), {
        concurrency: 1,
      });

      const durations = Array.map(runs, Tuple.get(0));
      const fastest = Array.reduce(durations, Duration.infinity, Duration.min);
      const measured = `warm PreToolUse: fastest ${inMillis(fastest)}, median ${inMillis(median(durations))} of ${MEASURED_RUNS} runs, budget ${inMillis(STARTUP_BUDGET)}`;
      const processRuns = Array.map(runs, Tuple.get(1));

      // Printed on every run, so a passing run can be compared with a failing one.
      yield* Console.log(measured);
      assert.isTrue(Duration.isLessThanOrEqualTo(fastest, STARTUP_BUDGET), measured);
      assert.deepStrictEqual(
        Array.map(processRuns, (run) => {
          return run.exitCode;
        }),
        Array.replicate(0, MEASURED_RUNS),
      );
    });
  });
});
