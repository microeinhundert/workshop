import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Struct } from 'effect';

import type { ObservedNpmTarget, ObservedSite, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { planReleases, type ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { planSites } from '#src/features/plan/model/site-plan.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { planOf, STAGED, STAGING, stateWith, UNRELEASED } from '#tests/helpers/observed-widgets.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { PUSH_TO_MAIN } from '#tests/helpers/release-scenario.ts';
import { SITE_CONFIG } from '#tests/helpers/site-scenario.ts';

/**
 * A row of the table: the observed state of a push to `main` and the plan it makes.
 */
interface PendingRow {
  readonly plan: ReleasePlan;
  readonly state: ObservedState;
  readonly title: string;
}

/**
 * A state of the given npm targets in which the Project's pending changesets bump the given workspaces.
 */
const bumping = (bumped: readonly string[], ...targets: readonly ObservedNpmTarget[]) => {
  return Struct.assign(stateWith(...targets), {
    bumped,
  });
};

/**
 * `@acme/site` at 1.3.0, with nothing of its release made.
 */
const UNRELEASED_SITE: ObservedSite = {
  deployments: [],
  kind: 'pages',
  releases: [],
  tag: {
    commit: Option.none(),
    name: 'site@1.3.0',
  },
  version: '1.3.0',
  workspace: '@acme/site',
};

describe('Release plan with pending changesets', () => {
  it.effect.each<PendingRow>([
    {
      plan: Struct.assign(planOf(), {
        notices: ['@acme/widgets 1.3.0 is not released while pending changesets bump @acme/widgets: the release pull request versions them, and merging it releases the new version.'],
      }),
      state: bumping(['@acme/widgets'], UNRELEASED),
      title: 'holds an untagged version whose workspace the pending changesets bump, saying so',
    },
    {
      plan: planOf(STAGING),
      state: bumping(['@acme/gadgets'], UNRELEASED),
      title: 'stages an untagged version whose workspace no pending changeset bumps',
    },
    {
      plan: planOf(STAGING),
      state: bumping(
        ['@acme/widgets'],
        Struct.assign(UNRELEASED, {
          registry: STAGED,
        }),
      ),
      title: 'finishes a version staged before its workspace’s changesets were pending',
    },
  ])('$title', ({ plan, state }) => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(VALID_CONFIG);

      assert.deepStrictEqual(planReleases(config, state, PUSH_TO_MAIN), plan);
    });
  });

  it.effect('holds an untagged site version whose workspace the pending changesets bump, saying so', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(SITE_CONFIG);

      const planned = planSites(
        config,
        {
          bumped: ['@acme/site'],
          commit: RELEASED_COMMIT,
          defaultBranch: 'main',
          files: [],
          sites: [UNRELEASED_SITE],
          targets: [],
        },
        PUSH_TO_MAIN,
      );

      assert.deepStrictEqual(planned, {
        notices: ['@acme/site 1.3.0 is not released while pending changesets bump @acme/site: the release pull request versions them, and merging it releases the new version.'],
        siteDeploys: [],
        siteReleases: [],
      });
    });
  });
});
