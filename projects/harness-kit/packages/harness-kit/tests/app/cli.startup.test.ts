import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Console, Duration, Effect, Function, Number, Option } from 'effect';

import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookPayload, hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinCpuIn, runReferenceCpuIn } from '#tests/helpers/bundled-bin.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { NO_PUSH_CONFIG } from '#tests/helpers/config-modules.ts';
import { repositoryConfigProject } from '#tests/helpers/repository-files.ts';

/**
 * The most CPU time a warm `PreToolUse` hook may use, from starting Node to its exit, user and system together, on an
 * idle machine; Claude Code waits for it before every tool call (docs/bin.md). It is the limit of the kit's own work:
 * the stand-in's budget stays under it, while the repository's configuration adds work of its own as it loads.
 */
const STARTUP_BUDGET = Duration.millis(200);

/**
 * The budget of the stand-in configuration's call: its fastest of {@link MEASURED_RUNS} runs was 140.8 to 147.3 ms in
 * eight runs of the suite on a 4-core cloud container (a spread of 6.5 ms; one run at load factor 1.33 reached 178.2
 * ms, which its factor scales the budget to 226 ms for), so 170 ms leaves 23 ms (about 16 %) of room above the worst
 * idle run and a regression of 25 ms or more fails, where the limit of 200 ms let one of 55 ms by (#1713). Under load
 * the budget grows by {@link loadFactor}.
 */
const STAND_IN_BUDGET = Duration.millis(170);

/**
 * The budget of the verifier's call under the repository's configuration: its fastest run was 155.3 to 168.5 ms in the
 * same runs but one at load factor 1.29 (212.6 ms, held to 246 ms), a spread of 13 ms, so 195 ms leaves 27 ms above the
 * worst of them and 18 ms above a ninth run (176.6 ms, with other workers busy and the reference at idle speed). Its
 * median reached 206.5 ms while its fastest stayed at 165.7 ms, which is why the median is printed and held to nothing.
 *
 * Since the configuration reads the kit's public surface from the markers in its modules, it loads Effect unbundled
 * from `node_modules` and runs the search as it loads, which the kit's limit does not cover: the fastest run was 307.4
 * to 357.4 ms in nine runs on the same kind of container (about 255 ms of wall time, against 150 ms before), so 390 ms
 * leaves 33 ms above the worst of them.
 */
const VERIFIER_BUDGET = Duration.millis(390);

/**
 * The CPU time of the reference run (`tests/fixtures/spawned/reference-work.mjs`, fixed work that uses no code of the
 * kit) on an idle machine: its fastest of {@link MEASURED_RUNS} runs was 76 to 85 ms.
 */
const REFERENCE_IDLE = Duration.millis(75);

/**
 * The measured runs after the warm-up, each of the hook next to a run of the reference. Load from outside the suite
 * (other packages of a root check, which also run browsers) inflates the CPU time of a process itself, not only its
 * wall time (frequency scaling, shared caches): the hook's fastest run reached 203 ms in a root check, against 150 ms
 * alone (#1479). The reference, run in turn with the hook, is inflated by the same load, so the hook's fastest run is
 * held to a budget that grows with the reference's fastest, which a regression of the kit moves the hook by and the
 * reference not. The median is printed and held to nothing: runs that share one loaded stretch moved it (3640 ms once,
 * against 130 to 170 ms alone). The package's other suites do not compete: this one runs alone after them
 * (`TIMING_SUITES` in `tooling/test/test-settings.ts`).
 */
const MEASURED_RUNS = 11;

/**
 * How often a failed measurement is taken again: load from other workers of a root check comes and goes within seconds
 * (#1728) and inflates every one of a measurement's runs at once, which the load factor, taken from the fastest runs of
 * two moments, does not always show. A regression of the kit fails every attempt; a stretch of load rarely spans three.
 */
const RETRIES = 2;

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
 * How much the machine inflates CPU time as the reference shows it: the fastest reference run over its idle time, and
 * never below one, so that an idle machine is held to the plain budget.
 */
const loadFactor = (reference: readonly Duration.Duration[]) => {
  return Number.max(1, Duration.toMillis(fastest(reference)) / Duration.toMillis(REFERENCE_IDLE));
};

/**
 * A duration as the suite prints it: in milliseconds, to one decimal.
 */
const inMillis = (duration: Duration.Duration) => {
  return `${Duration.toMillis(duration).toFixed(1)} ms`;
};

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
 * One run of the reference, then one of the hook, so that both see the same load.
 */
const measuredPair = Effect.fn('measuredPair')(function* (project: string, payload: Effect.Effect<string>) {
  const reference = yield* runReferenceCpuIn(project);
  const hook = yield* measuredHook(project, payload);

  // Its own check of its result fails with exit code 1, so a run that did not do the work is no measurement.
  assert.strictEqual(reference.run.exitCode, 0, `the reference run exited ${reference.run.exitCode}: ${reference.run.stderr}`);

  return {
    hook,
    reference: reference.cpu,
  };
});

/**
 * Runs the pair in the given project once to warm it, then {@link MEASURED_RUNS} times; prints the median and fastest
 * CPU and wall time of the hook and the CPU time of the reference, and fails when the hook's fastest CPU time exceeds
 * the budget grown by the load factor or a run does not allow the call.
 */
const assertWithinBudget = Effect.fn('assertWithinBudget')(function* (project: string, payload: Effect.Effect<string>, { budget: caseBudget, name }: { readonly budget: Duration.Duration; readonly name: string }) {
  yield* measuredPair(project, payload);

  const pairs = yield* Effect.forEach(Array.range(1, MEASURED_RUNS), Function.constant(measuredPair(project, payload)), {
    concurrency: 1,
  });

  const runs = Array.map(pairs, ({ hook }) => {
    return hook;
  });

  const reference = Array.map(pairs, (pair) => {
    return pair.reference;
  });

  const cpu = Array.map(runs, ({ cpu: used }) => {
    return used;
  });

  const wall = Array.map(runs, ({ wall: took }) => {
    return took;
  });

  const factor = loadFactor(reference);
  const budget = Duration.times(caseBudget, factor);

  const measured = `${name} over ${MEASURED_RUNS} runs: CPU median ${inMillis(median(cpu))} (fastest ${inMillis(fastest(cpu))}), wall median ${inMillis(median(wall))} (fastest ${inMillis(fastest(wall))}); reference CPU fastest ${inMillis(fastest(reference))} (idle ${inMillis(REFERENCE_IDLE)}, load factor ${factor.toFixed(2)}); CPU budget ${inMillis(caseBudget)} (limit ${inMillis(STARTUP_BUDGET)}), held to ${inMillis(budget)}`;

  // Printed on every run, so a passing run can be compared with a failing one.
  yield* Console.log(measured);
  assert.isTrue(Duration.isLessThanOrEqualTo(fastest(cpu), budget), measured);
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
    `answers a warm PreToolUse hook configured in TypeScript within ${Duration.format(STAND_IN_BUDGET)} of CPU time`,
    () => {
      return Effect.gen(function* () {
        const project = yield* configProject({
          'harness.config.ts': NO_PUSH_CONFIG,
        });

        yield* assertWithinBudget(project, hookPayload('PreToolUse'), {
          budget: STAND_IN_BUDGET,
          name: 'warm PreToolUse',
        });
      });
    },
    {
      retry: RETRIES,
      timeout: Duration.toMillis(SUITE_TIMEOUT),
    },
  );

  it.effect(
    `answers a warm PreToolUse hook of the verifier under the repository's own configuration within ${Duration.format(VERIFIER_BUDGET)} of CPU time`,
    () => {
      return Effect.gen(function* () {
        const project = yield* repositoryConfigProject();

        const payload = hookPayloadOf(
          HookInputSchema.cases.PreToolUse.make({
            ...preToolUse('npm run test -- --filter=@acme/site'),
            agentType: Option.some('verifier'),
          }),
        );

        yield* assertWithinBudget(project, payload, {
          budget: VERIFIER_BUDGET,
          name: "warm verifier PreToolUse with the repository's configuration",
        });
      });
    },
    {
      retry: RETRIES,
      timeout: Duration.toMillis(SUITE_TIMEOUT),
    },
  );
});
