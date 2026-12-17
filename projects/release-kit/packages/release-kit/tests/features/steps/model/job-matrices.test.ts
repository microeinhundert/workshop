import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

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
        pages: [],
        publish: [],
        releases: false,
        releaseSecret: '',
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
        pages: [],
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
        releaseSecret: '',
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
        pages: [],
        publish: [],
        releases: false,
        releaseSecret: '',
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
    {
      matrices: {
        deploy: [],
        pages: [
          {
            lane: 'prod',
            target: '@acme/site',
          },
        ],
        publish: [],
        releases: true,
        releaseSecret: '',
      },
      plan: {
        ...planOf(),
        siteDeploys: [
          {
            lane: 'prod',
            prerelease: false,
            signOff: false,
            tag: 'site@1.3.0',
            version: '1.3.0',
            workspace: '@acme/site',
          },
        ],
        siteReleases: [
          {
            commit: 'c0ffee0000000000000000000000000000000001',
            lane: 'prod',
            prerelease: false,
            tag: 'site@1.3.0',
            version: '1.3.0',
            workspace: '@acme/site',
          },
        ],
      },
      title: 'build and release a Pages site and deploy it in its own pages job, publishing nothing',
    },
    {
      matrices: {
        deploy: [],
        pages: [
          {
            lane: 'prod',
            target: '@acme/site',
          },
        ],
        publish: [],
        releases: false,
        releaseSecret: '',
      },
      plan: {
        ...planOf(),
        siteDeploys: [
          {
            from: '1.4.0',
            lane: 'prod',
            prerelease: false,
            signOff: false,
            tag: 'site@1.3.0',
            version: '1.3.0',
            workspace: '@acme/site',
          },
        ],
      },
      title: 'roll a Pages site back in the pages job alone, building nothing',
    },
    {
      matrices: {
        deploy: [
          {
            lane: 'prod',
            target: '@acme/site',
          },
        ],
        pages: [],
        publish: [],
        releases: false,
        releaseSecret: '',
      },
      plan: {
        ...planOf(),
        siteDeploys: [
          {
            lane: 'prod',
            prerelease: false,
            signOff: true,
            tag: 'site@1.3.0',
            version: '1.3.0',
            workspace: '@acme/site',
          },
        ],
      },
      title: 'record a Pages site awaiting its sign-off in the deploy job, entering no github-pages environment',
    },
  ])('$title', ({ matrices, plan }) => {
    assert.deepStrictEqual(jobMatrices(plan, {}, Option.none()), matrices);
  });

  it('hands each leg of the targets naming a token secret that name, and the release job the same', () => {
    const plan = planOf(STAGING, {
      ...STAGING,
      workspace: '@acme/gadgets',
    });

    const matrices = jobMatrices(
      plan,
      {
        '@acme/gadgets': 'SHARED_NPM',
        '@acme/widgets': 'SHARED_NPM',
      },
      Option.none(),
    );

    const secrets = [
      {
        lane: 'prod',
        secret: 'SHARED_NPM',
        target: '@acme/gadgets',
      },
      {
        lane: 'prod',
        secret: 'SHARED_NPM',
        target: '@acme/widgets',
      },
    ];

    assert.deepStrictEqual(matrices.publish, secrets);
    assert.deepStrictEqual(matrices.deploy, secrets);
    assert.strictEqual(matrices.releaseSecret, 'SHARED_NPM');
  });

  it('runs a deploy leg for the version a reject input names, though the plan holds nothing of its target and lane', () => {
    const matrices = jobMatrices(
      planOf(),
      {},
      Option.some({
        lane: 'prod',
        workspace: '@acme/widgets',
      }),
    );

    assert.deepStrictEqual(matrices, {
      deploy: [
        {
          lane: 'prod',
          target: '@acme/widgets',
        },
      ],
      pages: [],
      publish: [],
      releases: false,
      releaseSecret: '',
    });
  });
});
