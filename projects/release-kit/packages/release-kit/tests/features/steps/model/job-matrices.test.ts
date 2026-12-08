import { assert, describe, it } from '@effect/vitest';

import type { ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { type JobMatrices, jobMatrices } from '#src/features/steps/model/job-matrices.ts';
import { planOf, STAGING, WAITING } from '#tests/helpers/observed-widgets.ts';

/**
 * A row of the table: a plan and the matrices the plan job hands the later jobs.
 */
interface MatricesRow {
  readonly matrices: JobMatrices;
  readonly plan: ReleasePlan;
  readonly title: string;
}

describe('Job matrices', () => {
  it.each<MatricesRow>([
    {
      matrices: {
        deploy: [],
        publish: [],
        releases: false,
      },
      plan: planOf(),
      title: 'run no later job for a plan with nothing to do',
    },
    {
      matrices: {
        deploy: [
          {
            lane: 'next',
            target: '@acme/widgets',
          },
          {
            lane: 'prod',
            target: '@acme/widgets',
          },
        ],
        publish: [
          {
            lane: 'next',
            target: '@acme/widgets',
          },
          {
            lane: 'prod',
            target: '@acme/widgets',
          },
        ],
        releases: true,
      },
      plan: planOf(STAGING, {
        ...STAGING,
        distTag: 'next',
        lane: 'next',
      }),
      title: 'publish and deploy each target × lane a release goes into, once each, in order',
    },
    {
      matrices: {
        deploy: [
          {
            lane: 'staging',
            target: '@acme/gadgets',
          },
          {
            lane: 'prod',
            target: '@acme/widgets',
          },
        ],
        publish: [],
        releases: false,
      },
      plan: {
        ...planOf(),
        awaitingApproval: [WAITING],
        drift: [
          {
            distTag: 'staging',
            intended: '2.0.0',
            lane: 'staging',
            workspace: '@acme/gadgets',
          },
        ],
      },
      title: 'deploy where versions made before settle or a lane moves, publishing nothing',
    },
  ])('$title', ({ matrices, plan }) => {
    assert.deepStrictEqual(jobMatrices(plan), matrices);
  });
});
