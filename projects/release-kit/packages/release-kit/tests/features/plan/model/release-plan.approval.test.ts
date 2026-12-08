import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedState } from '#src/features/observe/model/observed-state.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { planReleases, type ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { DRAFT, EARLIER_WAITING, PENDING_DEPLOYMENT, planOf, PUBLISHED, releasedNewer, stateWith, TAGGED, UNRELEASED, WAITING } from '#tests/helpers/observed-widgets.ts';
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

describe('Release plan: approval and rejection', () => {
  it.effect.each<PlanRow>([
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        approved: [WAITING],
      },
      state: stateWith(
        Struct.assign(UNRELEASED, {
          deployment: Option.some(PENDING_DEPLOYMENT),
          registry: PUBLISHED,
          releases: [DRAFT],
          tag: TAGGED,
        }),
      ),
      title: 'finishes the approval of a published version whose GitHub Release is still a draft',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(),
      state: stateWith(
        Struct.assign(UNRELEASED, {
          registry: PUBLISHED,
          releases: [
            Struct.assign(DRAFT, {
              draft: false,
            }),
          ],
          tag: TAGGED,
        }),
      ),
      title: 'leaves a published release with no Deployment alone, recording none for it after the fact',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        notices: ['@acme/widgets 1.3.0 was rejected, so it is never staged again.'],
        rejected: [WAITING],
      },
      state: stateWith(
        Struct.assign(UNRELEASED, {
          rejected: true,
          releases: [DRAFT],
          tag: TAGGED,
        }),
      ),
      title: 'deletes the draft left on a rejected version',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        awaitingApproval: [WAITING],
      },
      state: stateWith(releasedNewer(EARLIER_WAITING)),
      title: 'lists an earlier version awaiting approval beside a newer one',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        approved: [WAITING],
      },
      state: stateWith(
        releasedNewer(
          Struct.assign(EARLIER_WAITING, {
            registry: PUBLISHED,
          }),
        ),
      ),
      title: 'finishes the approval of an earlier version once the registry publishes it',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        notices: ["@acme/widgets 1.3.0 is no longer on the registry: if it was rejected on npmjs.com, record that with a manual run's `reject` input."],
      },
      state: stateWith(
        releasedNewer(
          Struct.assign(EARLIER_WAITING, {
            registry: Option.none(),
          }),
        ),
      ),
      title: 'asks to record a rejection made on npmjs.com of an earlier version',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(),
      state: stateWith(
        releasedNewer(
          Struct.assign(EARLIER_WAITING, {
            registry: Option.none(),
            rejected: true,
            releases: [],
          }),
        ),
      ),
      title: 'says nothing more of an earlier rejected version with no draft left',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        rejected: [WAITING],
      },
      state: stateWith(
        releasedNewer(
          Struct.assign(EARLIER_WAITING, {
            rejected: true,
            releases: [],
          }),
        ),
      ),
      title: 'sweeps the npm staging a raced rejection left on an earlier version with no draft',
    },
  ])('$title', ({ config, event, plan, state }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);

      assert.deepStrictEqual(planReleases(decoded, state, event), plan);
    });
  });
});
