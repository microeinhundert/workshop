import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { emptyPlan, planSummary } from '#src/features/plan/model/release-plan.ts';
import { planOf, STAGING } from '#tests/helpers/observed-widgets.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

describe('Release plan summary', () => {
  it.effect('plans nothing for a Project before anything is observed', () => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(VALID_CONFIG);

      assert.deepStrictEqual(emptyPlan(decoded), planOf());
    });
  });

  it('summarizes a plan with no release as nothing to release, named after the Project', () => {
    assert.strictEqual(planSummary(planOf()), '## Release plan of widgets\n\nNothing to release.\n');
  });

  it('summarizes each planned release by its workspace, version and lane, then what awaits approval and the notices', () => {
    const summary = planSummary({
      awaitingApproval: [
        {
          tag: 'widgets@1.2.0',
          version: '1.2.0',
          workspace: '@acme/widgets',
        },
      ],
      notices: ['@acme/widgets 1.1.0 was rejected, so it is never staged again.'],
      project: 'widgets',
      releases: [STAGING],
    });

    assert.strictEqual(
      summary,
      `${unindent`
        ## Release plan of widgets

        - @acme/widgets 1.3.0 (npm) into prod under \`latest\`

        ### Awaiting approval

        - @acme/widgets 1.2.0 (widgets@1.2.0)

        ### Notices

        - @acme/widgets 1.1.0 was rejected, so it is never staged again.
      `}\n`,
    );
  });
});
