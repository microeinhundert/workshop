import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { laneApprovals } from '#src/features/settings/model/lane-approvals.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { MIXED } from '#tests/helpers/settings-fixtures.ts';

describe('Lane approvals', () => {
  it.effect('says how each target’s lane is approved: npm staging, a manual run, environment reviewers or not at all', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(MIXED);

      assert.deepStrictEqual(laneApprovals(config, true), [
        {
          lane: 'beta',
          mechanism: 'manual-run',
          workspace: '@acme/widgets',
        },
        {
          lane: 'hotfix',
          mechanism: 'none',
          workspace: '@acme/widgets',
        },
        {
          lane: 'next',
          mechanism: 'none',
          workspace: '@acme/site',
        },
        {
          lane: 'preview',
          mechanism: 'none',
          workspace: '@acme/site',
        },
        {
          lane: 'prod',
          mechanism: 'npm-staging',
          workspace: '@acme/widgets',
        },
        {
          lane: 'prod',
          mechanism: 'reviewers',
          workspace: '@acme/site',
        },
      ]);
      assert.deepStrictEqual(
        Array.map(laneApprovals(config, false), (approval) => {
          return approval.mechanism;
        }),
        ['manual-run', 'none', 'none', 'none', 'npm-staging', 'manual-run'],
      );
    });
  });
});
