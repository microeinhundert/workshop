import { describe, it } from '@effect/vitest';
import { Option, Struct } from 'effect';

import { CHAINED, CHAINED_UNGATED, inProd, inStaging, LATE, type PlanRow, plansRow, released } from '#tests/helpers/lane-plan-rows.ts';
import { DRAFT, EARLIER_WAITING, planOf, PUBLISHED, stateWith, TAGGED, UNRELEASED } from '#tests/helpers/observed-widgets.ts';
import { PUSH_TO_MAIN, WIDGETS_CONFIG } from '#tests/helpers/release-scenario.ts';

describe('Release plan: promotions and late approvals', () => {
  it.effect.each<PlanRow>([
    {
      config: CHAINED,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        signOffs: [
          {
            distTag: 'latest',
            from: '1.2.0',
            lane: 'prod',
            prerelease: false,
            tag: 'widgets@1.3.0',
            version: '1.3.0',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        released(
          {
            latest: '1.2.0',
            staging: '1.3.0',
          },
          [inStaging(9, '1.3.0', ['success']), inProd(3, '1.2.0', ['success'])],
        ),
      ),
      title: "promotes the previous lane's intended release to a lane with approval by awaiting a manual run's sign-off",
    },
    {
      config: CHAINED,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        signOffs: [
          {
            distTag: 'latest',
            from: '1.2.0',
            lane: 'prod',
            prerelease: false,
            tag: 'widgets@1.3.0',
            version: '1.3.0',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        released(
          {
            latest: '1.2.0',
            staging: '1.3.0',
          },
          [inProd(11, '1.3.0', ['pending']), inStaging(9, '1.3.0', ['success']), inProd(3, '1.2.0', ['success'])],
        ),
      ),
      title: 'lists a promotion awaiting its sign-off again on every run',
    },
    {
      config: CHAINED_UNGATED,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        approved: [
          {
            lane: 'staging',
            prerelease: false,
            tag: 'widgets@1.3.0',
            version: '1.3.0',
            workspace: '@acme/widgets',
          },
        ],
        deploys: [
          {
            distTag: 'stable',
            lane: 'prod',
            prerelease: false,
            tag: 'widgets@1.3.0',
            version: '1.3.0',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        Struct.assign(UNRELEASED, {
          deployments: [inStaging(3, '1.3.0', ['pending'])],
          distTags: {
            latest: '1.3.0',
          },
          published: ['1.2.0', '1.3.0'],
          registry: PUBLISHED,
          releases: [DRAFT],
          tag: TAGGED,
        }),
      ),
      title: 'promotes a version approved in this run along the chain into a lane without approval, in the same run',
    },
    {
      config: CHAINED_UNGATED,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        deploys: [
          {
            distTag: 'stable',
            from: '1.2.0',
            lane: 'prod',
            prerelease: false,
            tag: 'widgets@1.3.0',
            version: '1.3.0',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        released(
          {
            latest: '1.3.0',
            stable: '1.2.0',
          },
          [inProd(11, '1.3.0', ['failure', 'in_progress']), inStaging(9, '1.3.0', ['success']), inProd(3, '1.2.0', ['success'])],
        ),
      ),
      title: 'promotes again where the move of an earlier promotion failed',
    },
    {
      config: CHAINED,
      event: PUSH_TO_MAIN,
      plan: planOf(),
      state: stateWith(
        released(
          {
            latest: '1.4.0',
            staging: '1.3.0',
          },
          [inProd(11, '1.4.0', ['success']), inStaging(9, '1.3.0', ['success'])],
        ),
      ),
      title: 'never promotes an older release over a newer intended one',
    },
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        drift: [
          {
            current: '1.3.0',
            distTag: 'latest',
            intended: '1.4.0',
            lane: 'prod',
            workspace: '@acme/widgets',
          },
        ],
        superseded: [
          {
            lane: 'prod',
            prerelease: false,
            tag: 'widgets@1.3.0',
            version: '1.3.0',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        Struct.assign(
          released(
            {
              latest: '1.3.0',
            },
            [inProd(5, '1.4.0', ['success']), LATE],
          ),
          {
            earlier: [
              Struct.assign(EARLIER_WAITING, {
                deployment: Option.some(LATE),
                registry: PUBLISHED,
              }),
            ],
          },
        ),
      ),
      title: 'records a late approval of a version older than the intended release as superseded, and moves the dist-tag back',
    },
  ])('$title', plansRow);
});
