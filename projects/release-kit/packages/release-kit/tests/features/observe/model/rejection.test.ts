import { assert, describe, it } from '@effect/vitest';
import { Effect, Struct } from 'effect';

import { deployedEnvironments } from '#src/features/observe/model/deployments.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { REJECTED_DEPLOYMENT } from '#tests/helpers/release-scenario.ts';

describe('Rejection', () => {
  it.effect('reads rejections from the environments of the lanes fed by releases and manual runs, never snapshot lanes, by name', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(
        Struct.assign(VALID_CONFIG, {
          lanes: Struct.assign(VALID_CONFIG.lanes, {
            hotfix: {
              approval: true,
              source: 'dispatch',
            },
          }),
        }),
      );

      assert.deepStrictEqual(deployedEnvironments(config), ['widgets/hotfix', 'widgets/next', 'widgets/prod']);
    });
  });

  it('finds the rejection of the version among the Deployments, at any point of its history', () => {
    assert.isTrue(recordsRejection([REJECTED_DEPLOYMENT], '@acme/widgets', '1.3.0'));
  });

  it('finds no rejection of another version or another target', () => {
    assert.isFalse(recordsRejection([REJECTED_DEPLOYMENT], '@acme/widgets', '1.4.0'));
    assert.isFalse(recordsRejection([REJECTED_DEPLOYMENT], '@acme/gadgets', '1.3.0'));
  });

  it('counts neither a failure without the marker nor the marker on another state as a rejection', () => {
    const statuses: Deployment['statuses'] = [
      {
        description: 'The deployment job failed.',
        state: 'failure',
      },
      {
        description: 'release-kit: rejected',
        state: 'inactive',
      },
    ];

    const failed = Struct.assign(REJECTED_DEPLOYMENT, {
      statuses,
    });

    assert.isFalse(recordsRejection([failed], '@acme/widgets', '1.3.0'));
  });
});
