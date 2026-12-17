import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { distTagsOf, moveByHand, releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { checkoutVersion, WIDGETS_CONFIG, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * `widgets` with `@acme/widgets` staged into `beta` and promoted to `prod` without a further approval, so a run can
 * hold a deploy leg for each lane, `beta`'s first.
 */
const TWO_LANES: ReleaseConfigInput = {
  ...WIDGETS_CONFIG,
  lanes: {
    beta: {
      approval: true,
      source: 'release',
    },
    prod: {
      after: 'beta',
      approval: false,
      source: 'release',
    },
  },
};

/**
 * A manual run whose `reject` input names `@acme/widgets` 1.3.0, which its `beta` deploy leg refuses while npm still
 * holds the version staged.
 */
const refusedRun = workflowRunOn(
  ReleaseEventSchema.cases.dispatch.make({
    branch: 'main',
    reject: {
      version: '1.3.0',
      workspace: '@acme/widgets',
    },
  }),
);

layer(SCENARIO_SERVICES)('A run of the shipped workflow’s jobs', (it) => {
  it.effect('runs the other legs of a matrix job though one failed, and ends with that leg’s failure', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0'], TWO_LANES);
      yield* checkoutVersion(world, configFile, {
        commit: 'c0ffee0000000000000000000000000000000130',
        version: '1.3.0',
      });
      yield* workflowRun(world, configFile, 'run-stage');
      const released = yield* distTagsOf(world);
      yield* moveByHand(world, 'latest', '1.1.0');

      const exit = yield* refusedRun(world, configFile, 'run-reject');
      const distTags = yield* distTagsOf(world);

      assert.strictEqual(released.latest, '1.2.0');
      assert.deepStrictEqual(failureTag(exit), Option.some('ApprovalRefused'));
      assert.strictEqual(distTags.latest, '1.2.0');
    });
  });
});
