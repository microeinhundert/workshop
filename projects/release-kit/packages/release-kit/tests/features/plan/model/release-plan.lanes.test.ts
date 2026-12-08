import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedNpmTarget, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { eventProblems } from '#src/features/plan/model/lane-moves.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { planReleases, type ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';
import { DRAFT, EARLIER_WAITING, planOf, PUBLISHED, releasedNewer, stateWith, TAGGED, UNRELEASED } from '#tests/helpers/observed-widgets.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { PUSH_TO_MAIN, WIDGETS_CONFIG } from '#tests/helpers/release-scenario.ts';

/**
 * A Project whose `@acme/widgets` lands in `staging` (approved on npm) and is promoted to `prod` (under `latest`), which
 * waits for a sign-off.
 */
const CHAINED: ReleaseConfigInput = {
  ...WIDGETS_CONFIG,
  lanes: {
    prod: {
      after: 'staging',
      approval: true,
      source: 'release',
    },
    staging: {
      approval: true,
      source: 'release',
    },
  },
};

/**
 * {@link CHAINED} with a `prod` lane that needs no sign-off.
 */
const CHAINED_UNGATED: ReleaseConfigInput = {
  ...CHAINED,
  lanes: {
    ...CHAINED.lanes,
    prod: {
      after: 'staging',
      approval: false,
      source: 'release',
    },
  },
  targets: [
    {
      distTags: {
        prod: 'stable',
        staging: 'latest',
      },
      kind: 'npm',
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
  ],
};

/**
 * The statuses of a Deployment, newest first, from their states.
 */
const statuses = (states: readonly DeploymentStatus['state'][]) => {
  return states.map((state): DeploymentStatus => {
    return {
      description: '',
      state,
    };
  });
};

/**
 * A Deployment of `@acme/widgets` at a version into a lane of `widgets`, with statuses of the given states, newest first.
 */
const deployment = (id: number, lane: string, version: string, states: readonly DeploymentStatus['state'][]): Deployment => {
  return {
    environment: `widgets/${lane}`,
    id,
    payload: {
      handle: `@acme/widgets@${version}`,
      run: 'run-1',
      target: '@acme/widgets',
      version,
    },
    ref: `widgets@${version}`,
    statuses: statuses(states),
  };
};

/**
 * `@acme/widgets` 1.4.0 released and published beside 1.2.0 and 1.3.0, with the given dist-tags and Deployments, newest
 * first.
 */
const released = (distTags: ObservedNpmTarget['distTags'], deployments: readonly Deployment[]): ObservedNpmTarget => {
  return Struct.assign(releasedNewer(), {
    deployments,
    distTags,
    published: ['1.2.0', '1.3.0', '1.4.0'],
  });
};

/**
 * A manual run deploying a version of `@acme/widgets` to a lane.
 */
const deployRun = (lane: string, version: string, workspace = '@acme/widgets') => {
  return ReleaseEventSchema.cases.dispatch.make({
    branch: 'main',
    deploy: {
      lane,
      version: {
        version,
        workspace,
      },
    },
  });
};

/**
 * A row of the planner's table: a configuration, an observed state and an event, and the plan they make.
 */
interface PlanRow {
  readonly config: ReleaseConfigInput;
  readonly event: ReleaseEvent;
  readonly plan: ReleasePlan;
  readonly state: ObservedState;
  readonly title: string;
}

/**
 * A row of the event's refusals: the problems the plan refuses an event with.
 */
interface ProblemRow {
  readonly config: ReleaseConfigInput;
  readonly event: ReleaseEvent;
  readonly problems: readonly string[];
  readonly title: string;
}

/**
 * The `prod` Deployment of 1.3.0, still pending when npm published it late.
 */
const LATE = deployment(3, 'prod', '1.3.0', ['pending']);

/**
 * The prod lane's history in most rows: 1.3.0 succeeded and is the intended release.
 */
const PROD_AT_130 = [deployment(5, 'prod', '1.3.0', ['success', 'in_progress', 'pending'])];

describe('Release plan: lanes', () => {
  it.effect.each<PlanRow>([
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        drift: [
          {
            current: '1.2.0',
            distTag: 'latest',
            intended: '1.3.0',
            lane: 'prod',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        released(
          {
            latest: '1.2.0',
          },
          PROD_AT_130,
        ),
      ),
      title: 'corrects a dist-tag moved back by hand to the intended release',
    },
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        drift: [
          {
            current: '1.4.0',
            distTag: 'latest',
            intended: '1.3.0',
            lane: 'prod',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        released(
          {
            latest: '1.4.0',
          },
          PROD_AT_130,
        ),
      ),
      title: 'corrects a dist-tag moved forward by hand to the intended release',
    },
    {
      config: WIDGETS_CONFIG,
      event: ReleaseEventSchema.cases.pull_request.make({
        branch: 'feature',
        number: 7,
      }),
      plan: {
        ...planOf(),
        drift: [
          {
            distTag: 'latest',
            intended: '1.3.0',
            lane: 'prod',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(released({}, PROD_AT_130)),
      title: 'corrects drift on every plan, whatever the event, a dist-tag removed included',
    },
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(),
      state: stateWith(
        released(
          {
            latest: '1.3.0',
          },
          [deployment(7, 'prod', '1.3.0', ['success', 'in_progress']), deployment(5, 'prod', '1.4.0', ['inactive', 'success'])],
        ),
      ),
      title: 'reads the intended release from the newest Deployment that succeeded, a rollback included',
    },
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(),
      state: stateWith(
        released(
          {
            latest: '1.3.0',
          },
          [deployment(9, 'prod', '1.2.0', ['inactive', 'pending']), ...PROD_AT_130],
        ),
      ),
      title: 'never takes a superseded Deployment, which never succeeded, for the intended release',
    },
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        notices: ['The `prod` lane of @acme/widgets has no intended release (no successful Deployment), so its dist-tag `latest` is left at 1.2.0: deploy the release it should run with a manual run of the release workflow (`target` @acme/widgets, `version`, `lane` prod) or `release-kit deploy`.'],
      },
      state: stateWith(
        released(
          {
            latest: '1.2.0',
          },
          [],
        ),
      ),
      title: 'only reports a lane with no intended release',
    },
    {
      config: WIDGETS_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        notices: ['The `prod` lane of @acme/widgets intends 1.3.0, which is no longer on the registry, so its dist-tag `latest` is left as it is: deploy the release it should run with a manual run of the release workflow (`target` @acme/widgets, `version`, `lane` prod) or `release-kit deploy`.'],
      },
      state: stateWith(
        Struct.assign(
          released(
            {
              latest: '1.2.0',
            },
            PROD_AT_130,
          ),
          {
            published: ['1.2.0', '1.4.0'],
          },
        ),
      ),
      title: 'only reports a lane whose intended version left the registry',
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
          [deployment(9, 'staging', '1.3.0', ['success']), deployment(3, 'prod', '1.2.0', ['success'])],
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
          [deployment(11, 'prod', '1.3.0', ['pending']), deployment(9, 'staging', '1.3.0', ['success']), deployment(3, 'prod', '1.2.0', ['success'])],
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
          deployments: [deployment(3, 'staging', '1.3.0', ['pending'])],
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
      config: CHAINED,
      event: PUSH_TO_MAIN,
      plan: planOf(),
      state: stateWith(
        released(
          {
            latest: '1.4.0',
            staging: '1.3.0',
          },
          [deployment(11, 'prod', '1.4.0', ['success']), deployment(9, 'staging', '1.3.0', ['success'])],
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
            [deployment(5, 'prod', '1.4.0', ['success']), LATE],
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
    {
      config: WIDGETS_CONFIG,
      event: deployRun('prod', '1.2.0'),
      plan: {
        ...planOf(),
        deploys: [
          {
            distTag: 'latest',
            from: '1.3.0',
            lane: 'prod',
            prerelease: false,
            tag: 'widgets@1.2.0',
            version: '1.2.0',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        released(
          {
            latest: '1.3.0',
          },
          PROD_AT_130,
        ),
      ),
      title: 'rolls a lane back to an older published release a manual run names, releasing nothing else',
    },
    {
      config: WIDGETS_CONFIG,
      event: deployRun('prod', '1.3.0'),
      plan: planOf(),
      state: stateWith(
        released(
          {
            latest: '1.3.0',
          },
          PROD_AT_130,
        ),
      ),
      title: 'deploys nothing where the lane already intends the release a manual run names',
    },
  ])('$title', ({ config, event, plan, state }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);

      assert.deepStrictEqual(planReleases(decoded, state, event), plan);
    });
  });

  it.effect.each<ProblemRow>([
    {
      config: WIDGETS_CONFIG,
      event: ReleaseEventSchema.cases.push.make({
        branch: 'feature',
      }),
      problems: ['no lane of widgets accepts a push to `feature`'],
      title: 'refuses an event no lane accepts',
    },
    {
      config: WIDGETS_CONFIG,
      event: ReleaseEventSchema.cases.pull_request.make({
        branch: 'feature',
        number: 7,
      }),
      problems: ['no lane of widgets accepts pull request #7'],
      title: 'refuses a pull request where no lane takes them',
    },
    {
      config: WIDGETS_CONFIG,
      event: deployRun('staging', '1.2.0'),
      problems: ['no lane of widgets accepts a manual run deploying to `staging`'],
      title: 'refuses a deployment to an undeclared lane',
    },
    {
      config: WIDGETS_CONFIG,
      event: deployRun('prod', '1.2.0', '@acme/gadgets'),
      problems: ['`target` names `@acme/gadgets`, which is no npm target of widgets carrying the `prod` lane'],
      title: 'refuses a deployment of a package the Project does not ship',
    },
    {
      config: WIDGETS_CONFIG,
      event: deployRun('prod', '1.5.0'),
      problems: ['@acme/widgets 1.5.0 is not published on the registry, so it cannot be deployed'],
      title: 'refuses a deployment of an unpublished version',
    },
    {
      config: CHAINED,
      event: deployRun('prod', '1.4.0'),
      problems: ['@acme/widgets 1.4.0 was never current on `staging`, the lane `prod` follows, so it cannot skip that lane\'s approval'],
      title: 'refuses a promotion that skips the lane before',
    },
    {
      config: WIDGETS_CONFIG,
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
        deploy: {
          lane: 'prod',
          version: {
            version: '1.2.0',
            workspace: '@acme/widgets',
          },
        },
        reject: {
          version: '1.4.0',
          workspace: '@acme/widgets',
        },
      }),
      problems: ['a manual run either records a rejection (`reject`) or deploys (`target`, `version`, `lane`), not both'],
      title: 'refuses a manual run that rejects and deploys at once',
    },
    {
      config: WIDGETS_CONFIG,
      event: deployRun('prod', '1.2.0'),
      problems: [],
      title: 'accepts a rollback to an older published release',
    },
  ])('$title', ({ config, event, problems }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);

      const state = stateWith(
        released(
          {
            latest: '1.3.0',
          },
          [deployment(9, 'staging', '1.3.0', ['success']), ...PROD_AT_130],
        ),
      );

      assert.deepStrictEqual(eventProblems(decoded, state, event), problems);
    });
  });

  it.effect('refuses a deployment of a version the lane rejected', () => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(WIDGETS_CONFIG);
      const rejected = Struct.assign(deployment(4, 'prod', '1.2.0', ['failure']), {
        statuses: [
          {
            description: 'release-kit: rejected',
            state: 'failure' as const,
          },
        ],
      });

      const state = stateWith(released({}, [rejected]));

      assert.deepStrictEqual(eventProblems(decoded, state, deployRun('prod', '1.2.0')), ['@acme/widgets 1.2.0 was rejected for `prod`, so it is never deployed there']);
    });
  });
});
