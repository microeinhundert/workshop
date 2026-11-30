import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Console, Duration, Effect, FileSystem, Function, Option, Path } from 'effect';

import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookPayload, hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinCpuIn } from '#tests/helpers/bundled-bin.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { NO_PUSH_CONFIG } from '#tests/helpers/config-modules.ts';

/**
 * The most CPU time a warm `PreToolUse` hook may use, from starting Node to its exit, user and system together; Claude
 * Code waits for it before every tool call. CPU time, unlike the time a run takes, hardly grows when other work loads
 * the machine, so the budget holds on a busy runner too.
 */
const STARTUP_BUDGET = Duration.millis(200);

/**
 * The measured runs after the warm-up; their median CPU time counts, so a few runs slowed by something outside the suite
 * do not fail the budget. The package's other suites do not compete: this one runs alone after them (`TIMING_SUITES` in
 * vite.config.ts).
 */
const MEASURED_RUNS = 11;

/**
 * How long the suite may take: the runs' wall time, unlike their CPU time, grows with the machine's load.
 */
const SUITE_TIMEOUT = Duration.seconds(60);

/**
 * The median of the given durations, the slower middle one for an even count.
 */
const median = (durations: readonly Duration.Duration[]) => {
  const sorted = Array.sort(durations, Duration.Order);

  return sorted[Math.floor(sorted.length / 2)] ?? Duration.infinity;
};

/**
 * The fastest of the given durations.
 */
const fastest = (durations: readonly Duration.Duration[]) => {
  return Array.reduce(durations, Duration.infinity, Duration.min);
};

/**
 * A duration as the suite prints it: in milliseconds, to one decimal.
 */
const inMillis = (duration: Duration.Duration) => {
  return `${Duration.toMillis(duration).toFixed(1)} ms`;
};

/**
 * The configuration of the repository the kit is built in (ADR 0009), four folders above this file's folder, whose
 * hooks run this bin.
 */
const REPOSITORY_CONFIG = ['..', '..', '..', '..', 'harness.config.ts'];

/**
 * One `PreToolUse` run of the bundled bin in the given project, as a hook configuration runs it, with the CPU time it
 * used and how long it took: it loads the project's `harness.config.ts`, which imports the kit and its Effect, and runs
 * its Policies on the given payload.
 */
const measuredHook = Effect.fn('measuredHook')(function* (project: string, payload: Effect.Effect<string>) {
  const [wall, measured] = yield* Effect.timed(runBundledBinCpuIn(project, ['hook', 'PreToolUse'], payload));

  return {
    ...measured,
    wall,
  };
});

/**
 * Runs the hook in the given project once to warm it, then {@link MEASURED_RUNS} times; prints the median and fastest
 * CPU and wall time, and fails when the median CPU time exceeds the budget or a run does not allow the call.
 */
const assertWithinBudget = Effect.fn('assertWithinBudget')(function* (name: string, project: string, payload: Effect.Effect<string>) {
  yield* measuredHook(project, payload);

  const runs = yield* Effect.forEach(Array.range(1, MEASURED_RUNS), Function.constant(measuredHook(project, payload)), {
    concurrency: 1,
  });

  const cpu = Array.map(runs, ({ cpu: used }) => {
    return used;
  });

  const wall = Array.map(runs, ({ wall: took }) => {
    return took;
  });

  const measured = `${name} over ${MEASURED_RUNS} runs: CPU median ${inMillis(median(cpu))} (fastest ${inMillis(fastest(cpu))}), wall median ${inMillis(median(wall))} (fastest ${inMillis(fastest(wall))}); CPU budget ${inMillis(STARTUP_BUDGET)}`;

  // Printed on every run, so a passing run can be compared with a failing one.
  yield* Console.log(measured);
  assert.isTrue(Duration.isLessThanOrEqualTo(median(cpu), STARTUP_BUDGET), measured);
  assert.deepStrictEqual(
    Array.map(runs, ({ run }) => {
      return run.exitCode;
    }),
    Array.replicate(0, MEASURED_RUNS),
  );
});

// A live clock, since the runs are timed on it.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Bundled bin startup', (it) => {
  it.effect(
    `answers a warm PreToolUse hook configured in TypeScript within ${Duration.format(STARTUP_BUDGET)} of CPU time`,
    () => {
      return Effect.gen(function* () {
        const project = yield* configProject({
          'harness.config.ts': NO_PUSH_CONFIG,
        });

        yield* assertWithinBudget('warm PreToolUse', project, hookPayload('PreToolUse'));
      });
    },
    Duration.toMillis(SUITE_TIMEOUT),
  );

  it.effect(
    `answers a warm PreToolUse hook of the verifier under the repository's own configuration within ${Duration.format(STARTUP_BUDGET)} of CPU time`,
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const config = yield* fileSystem.readFileString(path.join(import.meta.dirname, ...REPOSITORY_CONFIG));

        const project = yield* configProject({
          'harness.config.ts': config,
        });

        const payload = hookPayloadOf(
          HookInputSchema.cases.PreToolUse.make({
            ...preToolUse('npm run test -- --filter=@studio/site'),
            agentType: Option.some('verifier'),
          }),
        );

        yield* assertWithinBudget("warm verifier PreToolUse with the repository's configuration", project, payload);
      });
    },
    Duration.toMillis(SUITE_TIMEOUT),
  );
});
