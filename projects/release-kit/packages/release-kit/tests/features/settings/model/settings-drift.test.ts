import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { intendedEnvironments, requiredSecrets } from '#src/features/settings/model/intended-environments.ts';
import { type ObservedSettings, settingsDrift } from '#src/features/settings/model/settings-drift.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { changed, MIXED, SET_UP, SETTLED } from '#tests/helpers/settings-fixtures.ts';

/**
 * A row of the drift table: the settings observed and the warnings they give.
 */
interface DriftRow {
  readonly settings: ObservedSettings;
  readonly title: string;
  readonly warnings: readonly string[];
}

describe('Settings drift', () => {
  it.effect.each<DriftRow>([
    {
      settings: SETTLED,
      title: 'warns of nothing where the settings are what setup makes, whatever the order of the refs',
      warnings: [],
    },
    {
      settings: {
        ...SETTLED,
        environments: Array.filter(SET_UP, (environment) => {
          return environment.name !== 'widgets/prod';
        }),
      },
      title: 'warns of a missing environment',
      warnings: ['the environment `widgets/prod` does not exist'],
    },
    {
      settings: {
        ...SETTLED,
        environments: changed('widgets/beta', (environment) => {
          return {
            ...environment,
            preventSelfReview: false,
            refMode: 'any',
            refs: [],
            waitTimer: 0,
          };
        }),
      },
      title: 'warns of a release lane that accepts any ref',
      warnings: ['the environment `widgets/beta` accepts any ref, not only branch main, tag widgets@*'],
    },
    {
      settings: {
        ...SETTLED,
        environments: changed('widgets/next', (environment) => {
          return {
            ...environment,
            preventSelfReview: false,
            refMode: 'protected',
            refs: [],
            waitTimer: 0,
          };
        }),
      },
      title: 'warns of a lane that accepts the protected branches',
      warnings: ['the environment `widgets/next` accepts the protected branches, not only branch develop'],
    },
    {
      settings: {
        ...SETTLED,
        environments: changed('widgets/beta', (environment) => {
          return {
            ...environment,
            refs: [
              {
                id: 9,
                name: 'main',
                type: 'branch',
              },
              {
                id: 10,
                name: '*',
                type: 'tag',
              },
            ],
          };
        }),
      },
      title: 'warns of a lane whose custom refs differ',
      warnings: ['the environment `widgets/beta` accepts tag *, branch main, not only branch main, tag widgets@*'],
    },
    {
      settings: {
        ...SETTLED,
        environments: changed('widgets/hotfix', (environment) => {
          return {
            ...environment,
            preventSelfReview: false,
            refMode: 'custom',
            refs: [
              {
                id: 9,
                name: 'main',
                type: 'branch',
              },
            ],
            waitTimer: 0,
          };
        }),
      },
      title: 'warns of a lane that limits refs where any may deploy',
      warnings: ['the environment `widgets/hotfix` accepts only branch main, where any ref may deploy'],
    },
    {
      settings: {
        ...SETTLED,
        environments: changed('widgets/prod', (environment) => {
          return {
            ...environment,
            reviewers: [],
          };
        }),
      },
      title: 'warns of a lane approved by reviewers that has none',
      warnings: ['the environment `widgets/prod` has no required reviewers, which its approval needs'],
    },
    {
      settings: {
        ...SETTLED,
        environments: changed('widgets/beta', (environment) => {
          return {
            ...environment,
            reviewers: [
              {
                id: 41,
                type: 'User',
              },
            ],
          };
        }),
      },
      title: 'leaves alone reviewers on a lane no reviewer approves, which setup keeps',
      warnings: [],
    },
    {
      settings: {
        environments: SET_UP,
        immutableReleases: false,
        secrets: [],
        staleInstances: ['widgets/pr-3'],
      },
      title: 'warns of immutable releases turned off, a missing secret and a stale lane instance',
      warnings: ['immutable releases are off', 'the repository has no secret `WIDGETS_NPM`', 'the lane-instance environment `widgets/pr-3` has no active Deployment'],
    },
  ])('$title', ({ settings, warnings }) => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(MIXED);

      assert.deepStrictEqual(settingsDrift(intendedEnvironments(config, 'main', true), requiredSecrets(config), settings), warnings);
    });
  });
});
