import { assert } from '@effect/vitest';
import { Array, Effect, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedNpmTarget, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { planReleases, type ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';
import { releasedNewer } from '#tests/helpers/observed-widgets.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { WIDGETS_CONFIG } from '#tests/helpers/release-scenario.ts';

/**
 * A Project whose `@acme/widgets` lands in `staging` (approved on npm) and is promoted to `prod` (under `latest`),
 * which waits for a sign-off.
 */
export const CHAINED: ReleaseConfigInput = {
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
export const CHAINED_UNGATED: ReleaseConfigInput = {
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
  return Array.map(states, (state): DeploymentStatus => {
    return {
      description: '',
      state,
    };
  });
};

/**
 * A Deployment of `@acme/widgets` into a lane of `widgets`, by its id and version, with statuses of the given states,
 * newest first.
 */
const deploymentIn = (lane: string) => {
  return (id: number, version: string, states: readonly DeploymentStatus['state'][]): Deployment => {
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
};

/**
 * A Deployment of `@acme/widgets` into `prod` ({@link deploymentIn}).
 */
export const inProd = deploymentIn('prod');

/**
 * A Deployment of `@acme/widgets` into `staging` ({@link deploymentIn}).
 */
export const inStaging = deploymentIn('staging');

/**
 * `@acme/widgets` 1.4.0 released and published beside 1.2.0 and 1.3.0, with the given dist-tags and Deployments, newest
 * first.
 */
export const released = (distTags: ObservedNpmTarget['distTags'], deployments: readonly Deployment[]): ObservedNpmTarget => {
  return Struct.assign(releasedNewer(), {
    deployments,
    distTags,
    published: ['1.2.0', '1.3.0', '1.4.0'],
  });
};

/**
 * A manual run deploying a version of `@acme/widgets` to a lane.
 */
export const deployRun = (lane: string, version: string, workspace = '@acme/widgets') => {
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
 * The `prod` Deployment of 1.3.0, still pending when npm published it late.
 */
export const LATE = inProd(3, '1.3.0', ['pending']);

/**
 * The prod lane's history in most rows: 1.3.0 succeeded and is the intended release.
 */
export const PROD_AT_130 = [inProd(5, '1.3.0', ['success', 'in_progress', 'pending'])];

/**
 * A row of the planner's table: a configuration, an observed state and an event, and the plan they make.
 */
export interface PlanRow {
  readonly config: ReleaseConfigInput;
  readonly event: ReleaseEvent;
  readonly plan: ReleasePlan;
  readonly state: ObservedState;
  readonly title: string;
}

/**
 * Asserts that a row's configuration, state and event make its plan.
 */
export const plansRow = Effect.fnUntraced(function* ({ config, event, plan, state }: PlanRow) {
  const decoded = yield* decodedConfig(config);

  assert.deepStrictEqual(planReleases(decoded, state, event), plan);
});
