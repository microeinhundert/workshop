import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedSite } from '#src/features/observe/model/observed-state.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { planSites, type SitePlan } from '#src/features/plan/model/site-plan.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { attachedAsset, halfUploaded } from '#tests/helpers/release-assets.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { PUSH_TO_MAIN } from '#tests/helpers/release-scenario.ts';
import { SITE_CONFIG } from '#tests/helpers/site-scenario.ts';

/**
 * A row of the table: a configuration, the observed site and the site plan a push to `main` makes of them.
 */
interface SiteRow {
  readonly config: ReleaseConfigInput;
  readonly plan: SitePlan;
  readonly site: ObservedSite;
  readonly title: string;
}

/**
 * `@acme/site` at 1.3.0, with nothing of its release made.
 */
const UNRELEASED: ObservedSite = {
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

/**
 * `@acme/site` 1.3.0 tagged, its published GitHub Release carrying the site build.
 */
const RELEASED = Struct.assign(UNRELEASED, {
  releases: [
    {
      assets: [attachedAsset(7, 'acme-site-1.3.0-site.tar.gz')],
      body: 'The site gains a dark theme.',
      draft: false,
      id: 7,
      name: 'site@1.3.0',
      prerelease: false,
      tag: 'site@1.3.0',
    },
  ],
  tag: {
    commit: Option.some(RELEASED_COMMIT),
    name: 'site@1.3.0',
  },
});

/**
 * A Deployment of `@acme/site` 1.3.0 to `site/prod` with the given status.
 */
const deployment = (state: 'failure' | 'success', description: string): Deployment => {
  return {
    environment: 'site/prod',
    id: 11,
    payload: {
      handle: 'site@1.3.0/acme-site-1.3.0-site.tar.gz',
      run: '4242',
      target: '@acme/site',
      version: '1.3.0',
    },
    ref: 'site@1.3.0',
    statuses: [
      {
        description,
        state,
      },
    ],
  };
};

/**
 * The deployment of `@acme/site` 1.3.0 into `prod`.
 */
const DEPLOY = {
  lane: 'prod',
  prerelease: false,
  signOff: false,
  tag: 'site@1.3.0',
  version: '1.3.0',
  workspace: '@acme/site',
};

describe('Site plan', () => {
  it.effect.each<SiteRow>([
    {
      config: SITE_CONFIG,
      plan: {
        notices: [],
        siteDeploys: [DEPLOY],
        siteReleases: [
          {
            commit: RELEASED_COMMIT,
            lane: 'prod',
            prerelease: false,
            tag: 'site@1.3.0',
            version: '1.3.0',
            workspace: '@acme/site',
          },
        ],
      },
      site: UNRELEASED,
      title: 'releases and deploys an unreleased version',
    },
    {
      config: SITE_CONFIG,
      plan: {
        notices: [],
        siteDeploys: [DEPLOY],
        siteReleases: [],
      },
      site: RELEASED,
      title: 'only deploys a version whose release carries its site build',
    },
    {
      config: SITE_CONFIG,
      plan: {
        notices: [],
        siteDeploys: [DEPLOY],
        siteReleases: [
          {
            commit: RELEASED_COMMIT,
            lane: 'prod',
            prerelease: false,
            tag: 'site@1.3.0',
            version: '1.3.0',
            workspace: '@acme/site',
          },
        ],
      },
      site: Struct.assign(RELEASED, {
        releases: halfUploaded(RELEASED.releases),
      }),
      title: 'releases a version again whose site build was only half uploaded',
    },
    {
      config: SITE_CONFIG,
      plan: {
        notices: [],
        siteDeploys: [],
        siteReleases: [],
      },
      site: Struct.assign(RELEASED, {
        deployments: [deployment('success', 'Deployed.')],
      }),
      title: 'does nothing once the lane serves the version',
    },
    {
      config: SITE_CONFIG,
      plan: {
        notices: ['@acme/site 1.3.0 was rejected for `prod`, so it is never deployed there.'],
        siteDeploys: [],
        siteReleases: [],
      },
      site: Struct.assign(RELEASED, {
        deployments: [deployment('failure', REJECTION_MARKER)],
      }),
      title: 'never deploys a version rejected in the lane, saying so',
    },
    {
      config: SITE_CONFIG,
      plan: {
        notices: ['@acme/site 1.3.0 is older than 1.4.0, which `prod` serves since, so it is not deployed there; a manual run with `target`, `version` and `lane` rolls the lane back.'],
        siteDeploys: [],
        siteReleases: [],
      },
      site: Struct.assign(RELEASED, {
        deployments: [
          {
            ...deployment('success', 'Deployed.'),
            payload: {
              handle: 'site@1.4.0/acme-site-1.4.0-site.tar.gz',
              run: '4243',
              target: '@acme/site',
              version: '1.4.0',
            },
            ref: 'site@1.4.0',
          },
        ],
      }),
      title: 'never rolls the lane back from a newer version it serves, saying so',
    },
    {
      config: {
        ...SITE_CONFIG,
        lanes: {
          prod: {
            approval: true,
            source: 'release',
          },
        },
      },
      plan: {
        notices: [],
        siteDeploys: [
          {
            ...DEPLOY,
            signOff: true,
          },
        ],
        siteReleases: [],
      },
      site: RELEASED,
      title: 'awaits a sign-off into a lane with approval',
    },
    {
      config: SITE_CONFIG,
      plan: {
        notices: ['@acme/site 1.4.0-beta.0 is a prerelease, but the target carries no `release` lane named after its pre tag, so it is not released.'],
        siteDeploys: [],
        siteReleases: [],
      },
      site: Struct.assign(UNRELEASED, {
        tag: {
          commit: Option.none(),
          name: 'site@1.4.0-beta.0',
        },
        version: '1.4.0-beta.0',
      }),
      title: 'leaves a prerelease with no lane of its pre tag, saying so',
    },
  ])('$title', ({ config, plan, site }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);

      const planned = planSites(
        decoded,
        {
          bumped: [],
          commit: RELEASED_COMMIT,
          defaultBranch: 'main',
          files: [],
          sites: [site],
          targets: [],
        },
        PUSH_TO_MAIN,
      );

      assert.deepStrictEqual(planned, plan);
    });
  });
});
