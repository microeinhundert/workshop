import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedState } from '#src/features/observe/model/observed-state.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { planReleases, type ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { DRAFT, planOf, STAGED, STAGING, stateWith, TAGGED, UNRELEASED } from '#tests/helpers/observed-widgets.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { PUSH_TO_MAIN } from '#tests/helpers/release-scenario.ts';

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

describe('Release plan', () => {
  it.effect.each<PlanRow>([
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(STAGING),
      state: stateWith(UNRELEASED),
      title: "stages an untagged version into the target's first release lane under `latest`",
    },
    {
      config: VALID_CONFIG,
      event: ReleaseEventSchema.make({
        branch: 'feature',
      }),
      plan: planOf(),
      state: stateWith(UNRELEASED),
      title: 'releases nothing on a push to another branch than the default one',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(),
      state: stateWith(),
      title: 'releases nothing when no target was observed',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(STAGING),
      state: stateWith(
        Struct.assign(UNRELEASED, {
          registry: STAGED,
        }),
      ),
      title: 'finishes a release whose version was staged but never tagged',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(STAGING),
      state: stateWith(
        Struct.assign(UNRELEASED, {
          registry: STAGED,
          tag: TAGGED,
        }),
      ),
      title: 'finishes a release that was tagged but has no GitHub Release',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(STAGING),
      state: stateWith(
        Struct.assign(UNRELEASED, {
          registry: STAGED,
          releases: [
            Struct.assign(DRAFT, {
              assets: [],
            }),
          ],
          tag: TAGGED,
        }),
      ),
      title: 'finishes a release whose GitHub Release lacks the tarball',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        awaitingApproval: [
          {
            tag: 'widgets@1.3.0',
            version: '1.3.0',
            workspace: '@acme/widgets',
          },
        ],
      },
      state: stateWith(
        Struct.assign(UNRELEASED, {
          registry: STAGED,
          releases: [DRAFT],
          tag: TAGGED,
        }),
      ),
      title: 'lists a staged, tagged and drafted version as awaiting approval and plans nothing for it',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        notices: ['@acme/widgets 1.3.0 is tagged but not on the registry: it was rejected on npm, so it is never staged again.'],
      },
      state: stateWith(
        Struct.assign(UNRELEASED, {
          tag: TAGGED,
        }),
      ),
      title: 'never stages again a tagged version the registry lacks',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        notices: ['@acme/widgets 1.3.0 was rejected, so it is never staged again.'],
      },
      state: stateWith(
        Struct.assign(UNRELEASED, {
          rejected: true,
        }),
      ),
      title: 'never stages a version with a recorded rejection, even untagged',
    },
    {
      config: {
        ...VALID_CONFIG,
        targets: [
          {
            kind: 'npm',
            lanes: ['staging'],
            tag: 'widgets@{version}',
            workspace: '@acme/widgets',
          },
        ],
      },
      event: PUSH_TO_MAIN,
      plan: planOf(),
      state: stateWith(UNRELEASED),
      title: 'releases nothing for a target that carries no release lane',
    },
    {
      config: {
        ...VALID_CONFIG,
        targets: [
          {
            distTags: {
              prod: 'stable',
            },
            kind: 'npm',
            tag: 'widgets@{version}',
            workspace: '@acme/widgets',
          },
        ],
      },
      event: PUSH_TO_MAIN,
      plan: planOf(
        Struct.assign(STAGING, {
          distTag: 'stable',
        }),
      ),
      state: stateWith(UNRELEASED),
      title: 'stages under the dist-tag the target names for its lane',
    },
    {
      config: {
        ...VALID_CONFIG,
        lanes: {
          beta: {
            approval: true,
            source: 'release',
          },
        },
      },
      event: PUSH_TO_MAIN,
      plan: planOf(
        Struct.assign(STAGING, {
          distTag: 'beta',
          lane: 'beta',
        }),
      ),
      state: stateWith(UNRELEASED),
      title: 'stages under the lane’s own name for a lane other than `prod`',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(
        Struct.assign(STAGING, {
          prerelease: true,
          tag: 'widgets@2.0.0-beta.1',
          version: '2.0.0-beta.1',
        }),
      ),
      state: stateWith(
        Struct.assign(UNRELEASED, {
          tag: {
            commit: Option.none(),
            name: 'widgets@2.0.0-beta.1',
          },
          version: '2.0.0-beta.1',
        }),
      ),
      title: 'marks a prerelease version as a prerelease',
    },
  ])('$title', ({ config, event, plan, state }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);

      assert.deepStrictEqual(planReleases(decoded, state, event), plan);
    });
  });
});
