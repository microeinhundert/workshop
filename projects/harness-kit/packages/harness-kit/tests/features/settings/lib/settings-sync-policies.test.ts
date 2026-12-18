import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber, Function } from 'effect';
import { TestClock } from 'effect/testing';

import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { policyReports } from '#src/features/settings/lib/settings-sync-policies.ts';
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

describe('policyReports', () => {
  it.effect('names the context of each Policy, its failure, its crash and its timeout, and goes on after each', () => {
    return Effect.gen(function* () {
      const policies = [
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

      const reports = yield* policyReports(policies, '/project').pipe(Effect.forkChild);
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
});
