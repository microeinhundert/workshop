import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Struct } from 'effect';

import { planFiles } from '#src/features/plan/model/files-planner.ts';
import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { COMPLETE, deployed } from '#tests/helpers/files-plan-rows.ts';
import { PENDING_DEPLOYMENT, UNRELEASED } from '#tests/helpers/observed-widgets.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { PUSH_TO_MAIN } from '#tests/helpers/release-scenario.ts';
import { NPM_AND_PERSON } from '#tests/helpers/shared-release.ts';

/**
 * npm's Deployment of 1.4.0, which no Deployment of files names.
 */
const npmAlone = (state: DeploymentStatus['state']): Deployment => {
  return {
    ...PENDING_DEPLOYMENT,
    payload: {
      ...PENDING_DEPLOYMENT.payload,
      version: '1.4.0',
    },
    statuses: [
      {
        description: '',
        state,
      },
    ],
  };
};

describe('Versions npm released without files', () => {
  it.effect.each<{
    readonly newer: string | undefined;
    readonly state: DeploymentStatus['state'];
    readonly title: string;
  }>([
    {
      newer: '1.4.0',
      state: 'success',
      title: 'keep the latest badge from an older version whose files arrive late',
    },
    {
      newer: undefined,
      state: 'pending',
      title: 'are none while npm’s approval is unfinished, since the files may still come',
    },
  ])('$title', ({ newer, state }) => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(NPM_AND_PERSON);

      const plan = planFiles(
        config,
        {
          bumped: [],
          commit: RELEASED_COMMIT,
          defaultBranch: 'main',
          files: [
            deployed({
              ...COMPLETE,
              npmPublished: true,
            }),
          ],
          sites: [],
          targets: [
            {
              ...UNRELEASED,
              deployments: [npmAlone(state)],
              published: ['1.3.0', '1.4.0'],
            },
          ],
        },
        PUSH_TO_MAIN,
      );

      assert.deepStrictEqual(Array.map(plan.filePublications, Struct.get('newer')), [newer]);
    });
  });
});
