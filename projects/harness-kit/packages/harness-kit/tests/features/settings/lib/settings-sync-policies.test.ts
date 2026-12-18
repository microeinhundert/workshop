import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Function, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { policyReports } from '#src/features/settings/lib/settings-sync-policies.ts';
import { DryRunDrift } from '#src/shared/lib/dry-run.ts';
import { ForgeUnreachable } from '#tests/helpers/stand-in-failures.ts';

/**
 * A stand-in Policy of the given id that runs at `settings sync` and answers with the given run.
 */
const syncPolicy = (id: string, run: Effect.Effect<Decision, ForgeUnreachable>): Policy => {
  return {
    events: [],
    failMode: 'open',
    id: PolicyIdSchema.make(id),
    onSettingsSync: true,
    run: Function.constant(run),
    timeout: Duration.seconds(1),
  };
};

/**
 * A Policy for each way a sync Policy can end: with a context, with nothing, failed, crashed and past its timeout.
 */
const everyEnding = () => {
  return [
    syncPolicy(
      'wrote',
      Effect.succeed(
        DecisionSchema.cases.Context.make({
          text: 'Wrote the rules.',
        }),
      ),
    ),
    syncPolicy('quiet', Effect.succeed(DecisionSchema.cases.Allow.make({}))),
    syncPolicy(
      'failed',
      Effect.fail(
        ForgeUnreachable.make({
          message: 'the source is gone',
        }),
      ),
    ),
    syncPolicy('crashed', Effect.die(new Error('a bug'))),
    syncPolicy('slow', Effect.never),
  ];
};

describe('policyReports', () => {
  it.effect('names the context of each Policy, its failure, its crash and its timeout, and goes on after each', () => {
    return Effect.gen(function* () {
      const reports = yield* policyReports(everyEnding(), '/project').pipe(Effect.forkChild);
      yield* TestClock.adjust(Duration.seconds(2));
      const lines = yield* Fiber.join(reports);

      assert.lengthOf(lines, 4);
      assert.strictEqual(lines[0], 'Wrote the rules.');
      assert.include(lines[1], 'The entry failed failed: ');
      assert.include(lines[1], 'the source is gone');
      assert.include(lines[2], 'The entry crashed crashed: ');
      assert.include(lines[2], 'a bug');
      assert.strictEqual(lines[3], 'The entry slow did not finish within its timeout.');
    });
  });

  it.effect('reports a failure, a crash and a timeout as drift where `settings check` collects it, and a context as it is', () => {
    return Effect.gen(function* () {
      const drift = yield* Ref.make<readonly string[]>([]);
      const reports = yield* policyReports(everyEnding(), '/project').pipe(Effect.provideService(DryRunDrift, drift), Effect.forkChild);
      yield* TestClock.adjust(Duration.seconds(2));
      const lines = yield* Fiber.join(reports);
      const collected = yield* Ref.get(drift);

      assert.deepStrictEqual(lines, ['Wrote the rules.']);
      assert.deepStrictEqual(
        Array.map(collected, (line) => {
          return Array.headNonEmpty(String.split(line, ':'));
        }),
        ['The entry failed failed', 'The entry crashed crashed', 'The entry slow did not finish within its timeout.'],
      );
    });
  });
});
