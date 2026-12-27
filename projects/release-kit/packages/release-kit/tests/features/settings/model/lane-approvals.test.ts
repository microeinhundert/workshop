import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { approvalLines, laneApprovals } from '#src/features/settings/model/lane-approvals.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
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
        ['manual-run', 'none', 'npm-staging', 'workflow-run'],
      );
    });
  });

  it.effect('points an npm lane’s sign-off at a manual run or `release-kit deploy`, and a Pages lane’s at a manual run only, since `deploy` refuses Pages', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(MIXED);

      assert.deepStrictEqual(approvalLines(laneApprovals(config, false)), [
        '- `beta` of `@acme/widgets`: a manual run of the release workflow or `release-kit deploy` signs it off',
        '- `hotfix` of `@acme/widgets`: no approval',
        '- `prod` of `@acme/widgets`: npm two-factor approval of the staged publish (`release-kit approve`)',
        '- `prod` of `@acme/site`: a manual run of the release workflow signs it off',
      ]);
    });
  });

  it.effect('approves the files beside an npm package with the package, by npm staging', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig({
        ...VALID_CONFIG,
        targets: [
          ...VALID_CONFIG.targets,
          {
            files: [
              {
                file: 'schema.json',
                name: 'schema.json',
              },
            ],
            kind: 'files',
            tag: 'widgets@{version}',
            workspace: '@acme/widgets',
          },
        ],
      });

      const prod = Array.filter(laneApprovals(config, true), (approval) => {
        return approval.lane === 'prod';
      });

      assert.deepStrictEqual(
        Array.map(prod, (approval) => {
          return approval.mechanism;
        }),
        ['npm-staging', 'npm-staging'],
      );
    });
  });
});
