import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { type FilePlan, NO_FILES } from '#src/features/plan/model/files-plan.ts';
import { planFiles } from '#src/features/plan/model/files-planner.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { COMPLETE, deployed, noted } from '#tests/helpers/files-plan-rows.ts';
import { draftedFiles, publicationOf, publishedFiles, unreleasedFiles } from '#tests/helpers/observed-files.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { PUSH_TO_MAIN } from '#tests/helpers/release-scenario.ts';
import { NPM_LEFT, WIDGETS_REMOVED } from '#tests/helpers/removed-files.ts';

/**
 * A row of the table: 1.3.0 as its open Deployment into `prod` still records it, and the plan a push to `main` makes of
 * it, in the Project that no longer has any target of `@acme/widgets` where the row does not say otherwise.
 */
interface RemovedRow {
  readonly config?: ReleaseConfigInput;
  readonly heldByNpm?: readonly string[];
  readonly plan: FilePlan;
  readonly title: string;
  readonly version: ObservedFilesVersion;
}

describe('File plan of a version whose files target is removed', () => {
  it.effect.each<RemovedRow>([
    {
      config: NPM_LEFT,
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'publishes a complete draft beside an npm target',
      version: COMPLETE,
    },
    {
      plan: noted(
        '@acme/widgets 1.3.0 is not published: its draft GitHub Release on widgets@1.3.0 has every file, and the configuration has no target of @acme/widgets any more. Put its files target back until the version is released, or give it up with a manual run’s `reject` input `@acme/widgets@1.3.0`.',
      ),
      title: 'does not publish the complete draft of a workspace without a target',
      version: COMPLETE,
    },
    {
      heldByNpm: ['1.3.0'],
      plan: noted(
        '@acme/widgets 1.3.0 is not published: its draft GitHub Release on widgets@1.3.0 has every file, and the configuration has no target of @acme/widgets any more. Put its npm and files targets back until the version is released or rejected on npm.',
      ),
      title: 'names npm’s target too where npm may hold the version',
      version: COMPLETE,
    },
    {
      plan: noted(
        '@acme/widgets 1.3.0 is not published: it has no GitHub Release on widgets@1.3.0, and the configuration has no target of @acme/widgets any more. Put its files target back until the version is released, or give it up with a manual run’s `reject` input `@acme/widgets@1.3.0`.',
      ),
      title: 'says so where the draft was deleted',
      version: {
        ...draftedFiles('1.3.0'),
        releases: [],
      },
    },
    {
      plan: noted(
        '@acme/widgets 1.3.0 is not published: it has no GitHub Release on widgets@1.3.0, and the configuration has no target of @acme/widgets any more. Put the tag widgets@1.3.0 back on the commit its files are built from first. Put its files target back until the version is released, or give it up with a manual run’s `reject` input `@acme/widgets@1.3.0`.',
      ),
      title: 'asks for the tag first where that was deleted too, without which the version is neither released nor given up',
      version: unreleasedFiles('1.3.0'),
    },
    {
      plan: NO_FILES,
      title: 'leaves a version alone that a person published',
      version: publishedFiles('1.3.0', 'schema.json'),
    },
    {
      plan: {
        ...noted('@acme/widgets 1.3.0 was rejected, so its files are never released.'),
        rejectedFiles: [
          {
            lane: 'prod',
            prerelease: false,
            tag: 'widgets@1.3.0',
            version: '1.3.0',
            workspace: '@acme/widgets',
          },
        ],
      },
      title: 'clears what is left of a rejected version',
      version: {
        ...COMPLETE,
        rejected: true,
      },
    },
  ])('$title', ({ config = WIDGETS_REMOVED, heldByNpm = [], plan, version }) => {
    return Effect.gen(function* () {
      const decoded = yield* decodedConfig(config);
      const { deployments, ...observed } = deployed(version);

      const planned = planFiles(
        decoded,
        {
          bumped: [],
          commit: RELEASED_COMMIT,
          defaultBranch: 'main',
          files: [],
          removedFiles: [
            {
              deployments,
              heldByNpm,
              versions: [observed],
              workspace: '@acme/widgets',
            },
          ],
          sites: [],
          targets: [],
        },
        PUSH_TO_MAIN,
      );

      assert.deepStrictEqual(planned, plan);
    });
  });
});
