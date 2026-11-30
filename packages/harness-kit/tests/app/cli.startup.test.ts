import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Function, Tuple } from 'effect';

import { runBundledBin } from '#tests/helpers/bundled-bin.ts';
import { hookPayload } from '#tests/helpers/harness-kit-run.ts';

/**
 * The longest a warm `PreToolUse` hook may take, from starting Node to its exit; Claude Code waits for it before every
 * tool call.
 */
const STARTUP_BUDGET = Duration.millis(200);

/**
 * The measured runs after the warm-up; the fastest counts, so a machine busy with other suites does not fail the budget.
 */
const MEASURED_RUNS = 5;

/**
 * One `PreToolUse` run of the bundled bin, with how long it took.
 */
const timedHook = Effect.timed(runBundledBin(['hook', 'PreToolUse'], hookPayload('PreToolUse')));

// A live clock, since the runs are timed on it.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Bundled bin startup', (it) => {
  it.effect(`answers a warm PreToolUse hook within ${Duration.format(STARTUP_BUDGET)}`, () => {
    return Effect.gen(function* () {
      yield* timedHook;

      const runs = yield* Effect.forEach(Array.range(1, MEASURED_RUNS), Function.constant(timedHook), {
        concurrency: 1,
      });

      const fastest = Array.reduce(Array.map(runs, Tuple.get(0)), Duration.infinity, Duration.min);
      const processRuns = Array.map(runs, Tuple.get(1));
      assert.isTrue(Duration.isLessThanOrEqualTo(fastest, STARTUP_BUDGET), `the fastest warm run took ${Duration.format(fastest)}`);
      assert.deepStrictEqual(
        Array.map(processRuns, (run) => {
          return run.exitCode;
        }),
        Array.replicate(0, MEASURED_RUNS),
      );
    });
  });
});
