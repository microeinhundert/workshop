import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedState } from '#src/features/observe/model/observed-state.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { planReleases, type ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { planOf, STAGING, stateWith, UNRELEASED } from '#tests/helpers/observed-widgets.ts';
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

/**
 * A Project in a `beta` prerelease train, with a `beta` and a `prod` release lane.
 */
const TRAIN_CONFIG: ReleaseConfigInput = {
  ...VALID_CONFIG,
  lanes: {
    beta: {
      approval: true,
      source: 'release',
    },
    prod: {
      approval: true,
      source: 'release',
    },
  },
  prerelease: 'beta',
};

/**
 * `@acme/widgets` at the train's first prerelease, 1.3.0-beta.0, with nothing of its release made.
 */
const BETA_UNRELEASED = Struct.assign(UNRELEASED, {
  tag: {
    commit: Option.none(),
    name: 'widgets@1.3.0-beta.0',
  },
  version: '1.3.0-beta.0',
});

/**
 * The release of `@acme/widgets` 1.3.0-beta.0 into `beta` under `beta`, marked a prerelease.
 */
const BETA_STAGING = Struct.assign(STAGING, {
  distTag: 'beta',
  lane: 'beta',
  prerelease: true,
  tag: 'widgets@1.3.0-beta.0',
  version: '1.3.0-beta.0',
});

describe('Release plan in a prerelease train', () => {
  it.effect.each<PlanRow>([
    {
      config: TRAIN_CONFIG,
      event: PUSH_TO_MAIN,
      plan: planOf(BETA_STAGING),
      state: stateWith(BETA_UNRELEASED),
      title: "stages a train's prerelease into the lane of its tag, under that lane's dist-tag, marked a prerelease",
    },
    {
      config: TRAIN_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        notices: ['@acme/widgets 1.3.0 is a stable version, but widgets is in its `beta` prerelease train, which makes no stable release: it is released once the train ends.'],
      },
      state: stateWith(UNRELEASED),
      title: 'makes no stable release during a train, saying so',
    },
    {
      config: VALID_CONFIG,
      event: PUSH_TO_MAIN,
      plan: {
        ...planOf(),
        notices: ['@acme/widgets 1.3.0-beta.0 is a prerelease of `beta`, but the target carries no `release` lane named `beta`, so it is not released.'],
      },
      state: stateWith(BETA_UNRELEASED),
      title: 'releases no prerelease whose tag names no release lane the target carries, saying so',
    },
  ])('$title', ({ config, event, plan, state }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);

      assert.deepStrictEqual(planReleases(decoded, state, event), plan);
    });
  });
});
