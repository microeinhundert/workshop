import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { EMPTY_OBSERVED_STATE } from '#src/features/observe/model/observed-state.ts';
import { planReleases, planSummary, type ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * A row of the planner's table: a configuration and the plan of a run that observes nothing.
 */
interface PlanRow {
  readonly config: ReleaseConfigInput;
  readonly plan: ReleasePlan;
  readonly title: string;
}

describe('Release plan', () => {
  it.effect.each<PlanRow>([
    {
      config: VALID_CONFIG,
      plan: {
        project: 'widgets',
        releases: [],
      },
      title: 'one npm target',
    },
    {
      config: {
        ...VALID_CONFIG,
        name: 'docs',
        targets: [
          {
            kind: 'pages',
            outputDirectory: 'dist',
            workspace: '@acme/docs',
          },
        ],
      },
      plan: {
        project: 'docs',
        releases: [],
      },
      title: 'one pages target',
    },
  ])('plans no release for $title when nothing is observed', ({ config, plan }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);

      assert.deepStrictEqual(planReleases(decoded, EMPTY_OBSERVED_STATE), plan);
    });
  });

  it.effect('summarizes a plan with no release as nothing to release, named after the Project', () => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(VALID_CONFIG);
      const plan = planReleases(decoded, EMPTY_OBSERVED_STATE);

      assert.strictEqual(planSummary(plan), '## Release plan of widgets\n\nNothing to release.\n');
    });
  });

  it('summarizes each planned release by its workspace, version and kind', () => {
    const summary = planSummary({
      project: 'widgets',
      releases: [
        {
          kind: 'npm',
          version: '1.3.0',
          workspace: '@acme/widgets',
        },
      ],
    });

    assert.strictEqual(summary, '## Release plan of widgets\n\n- @acme/widgets 1.3.0 (npm)\n');
  });
});
