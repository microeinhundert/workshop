import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { type IntendedEnvironment, intendedEnvironments, isLaneInstance, requiredSecrets } from '#src/features/settings/model/intended-environments.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { MIXED } from '#tests/helpers/settings-fixtures.ts';

describe('Intended environments', () => {
  it.effect('makes an environment per lane that is no pull request’s: release lanes accept the default branch and the tag patterns, push lanes their branches, the rest any ref', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(MIXED);

      const expected: readonly IntendedEnvironment[] = [
        {
          name: 'widgets/beta',
          refs: Option.some([
            {
              name: 'main',
              type: 'branch',
            },
            {
              name: 'widgets@*',
              type: 'tag',
            },
          ]),
          reviewed: false,
        },
        {
          name: 'widgets/hotfix',
          refs: Option.none(),
          reviewed: false,
        },
        {
          name: 'widgets/next',
          refs: Option.some([
            {
              name: 'develop',
              type: 'branch',
            },
          ]),
          reviewed: false,
        },
        {
          name: 'widgets/prod',
          refs: Option.some([
            {
              name: '@acme/site@*',
              type: 'tag',
            },
            {
              name: 'main',
              type: 'branch',
            },
            {
              name: 'widgets@*',
              type: 'tag',
            },
          ]),
          reviewed: true,
        },
      ];

      assert.deepStrictEqual(intendedEnvironments(config, 'main', true), expected);
      assert.isFalse(
        Array.some(intendedEnvironments(config, 'main', false), (environment) => {
          return environment.reviewed;
        }),
      );
    });
  });

  it.effect('names each npm target’s token secret, its own name or `NPM_TOKEN`, once', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(MIXED);

      const twoTargets = yield* decodedConfig({
        ...MIXED,
        targets: [
          {
            kind: 'npm',
            workspace: '@acme/widgets',
          },
          {
            kind: 'npm',
            workspace: '@acme/gadgets',
          },
        ],
      });

      assert.deepStrictEqual(requiredSecrets(config), ['WIDGETS_NPM']);
      assert.deepStrictEqual(requiredSecrets(twoTargets), ['NPM_TOKEN']);
    });
  });

  it.effect('tells the environments of a pull request’s lane instances from the lanes’ own, by the instance template or `pr-{number}`', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(MIXED);

      assert.deepStrictEqual(Array.filter(['widgets/preview-12', 'widgets/pr-3', 'widgets/prod', 'gadgets/pr-3', 'widgets/pr-x', 'widgets/preview-12/x'], isLaneInstance(config)), ['widgets/preview-12', 'widgets/pr-3']);
    });
  });
});
