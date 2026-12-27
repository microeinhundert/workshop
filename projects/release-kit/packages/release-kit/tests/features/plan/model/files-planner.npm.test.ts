import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import type { ObservedFiles, ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { NO_FILES } from '#src/features/plan/model/files-plan.ts';
import type { DeploymentStatus } from '#src/shared/model/github-records.ts';
import { COMPLETE, deployed, type FilesRow, noted, plannedFiles } from '#tests/helpers/files-plan-rows.ts';
import { draftedFiles, FILE_RELEASE, observedFiles, publicationOf, publishedFiles, unreleasedFiles } from '#tests/helpers/observed-files.ts';
import { handmadeDeployment, handmadeVersion, waitingArchive } from '#tests/helpers/person-files.ts';

/**
 * A version npm has only staged, or lacks.
 */
const unpublished = <Version extends ObservedFilesVersion>(observed: Version): Version => {
  return {
    ...observed,
    npmPublished: false,
  };
};

/**
 * A version npm has published.
 */
const onNpm = <Version extends ObservedFilesVersion>(observed: Version): Version => {
  return {
    ...observed,
    npmPublished: true,
  };
};

/**
 * A version whose rejection npm's Deployment records.
 */
const rejectedOnNpm = <Version extends ObservedFilesVersion>(observed: Version): Version => {
  return {
    ...unpublished(observed),
    rejected: true,
  };
};

/**
 * An observed target whose manifest's version is tagged on another commit than the run's.
 */
const elsewhere = (observed: ObservedFiles): ObservedFiles => {
  return {
    ...observed,
    tag: {
      commit: Option.some('c0ffee0000000000000000000000000000000000'),
      name: 'widgets@1.3.0',
    },
  };
};

/**
 * The status of a Deployment whose version waits.
 */
const PENDING: DeploymentStatus = {
  description: 'Waiting for npm to publish the version.',
  state: 'pending',
};

/**
 * The sweep of 1.3.0 once npm's rejection is recorded.
 */
const SWEEP = {
  lane: 'prod',
  prerelease: false,
  tag: 'widgets@1.3.0',
  version: '1.3.0',
  workspace: '@acme/widgets',
};

/**
 * What the plan says of 1.3.0 once npm's rejection is recorded.
 */
const REJECTED = '@acme/widgets 1.3.0 was rejected, so its files are never released.';

/**
 * 1.3.0 of another commit, its archive a person's, with its open Deployment and the given files on its draft.
 */
const waitingElsewhere = (...attached: readonly string[]) => {
  const deployment = handmadeDeployment('1.3.0');

  return elsewhere(
    observedFiles(
      {
        ...handmadeVersion(draftedFiles('1.3.0', ...attached)),
        deployment: Option.some(deployment),
      },
      [deployment],
    ),
  );
};

describe('File plan: beside an npm target', () => {
  it.effect.each<FilesRow>([
    {
      files: unpublished(observedFiles(unreleasedFiles('1.3.0'))),
      plan: {
        ...NO_FILES,
        fileReleases: [
          {
            ...FILE_RELEASE,
            npmPublished: false,
          },
        ],
      },
      title: 'releases the files with the version npm is about to stage',
    },
    {
      files: unpublished(observedFiles(COMPLETE)),
      plan: {
        ...NO_FILES,
        fileReleases: [
          {
            ...FILE_RELEASE,
            drafted: true,
            files: [],
            npmPublished: false,
          },
        ],
      },
      title: 'settles a complete version without a Deployment, building nothing, while npm has not published it',
    },
    {
      files: unpublished(deployed(COMPLETE)),
      plan: {
        ...NO_FILES,
        fileReleases: [
          {
            ...FILE_RELEASE,
            drafted: true,
            files: [],
            npmPublished: false,
          },
        ],
      },
      title: 'says on a Deployment without a status that the version waits for npm',
    },
    {
      files: unpublished(deployed(COMPLETE, PENDING)),
      plan: NO_FILES,
      title: 'has nothing to do for a complete version that waits for npm’s approval',
    },
    {
      files: unpublished(elsewhere(deployed(COMPLETE, PENDING))),
      plan: NO_FILES,
      title: 'has nothing to do for one of another commit either',
    },
    {
      files: onNpm(deployed(COMPLETE, PENDING)),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'publishes a complete version once npm has published it',
    },
    {
      files: onNpm(elsewhere(deployed(COMPLETE, PENDING))),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'publishes one of another commit as well',
    },
    {
      files: unpublished(waitingElsewhere('schema.json')),
      plan: {
        ...NO_FILES,
        waitingFiles: [
          {
            ...waitingArchive('1.3.0'),
            npmPublished: false,
          },
        ],
      },
      title: 'says of a version that waits for a person that npm has not published it',
    },
    {
      files: onNpm(waitingElsewhere('schema.json')),
      plan: {
        ...NO_FILES,
        waitingFiles: [
          {
            ...waitingArchive('1.3.0'),
            npmPublished: true,
          },
        ],
      },
      title: 'keeps a version npm has published waiting for a person',
    },
    {
      files: unpublished(deployed(publishedFiles('1.3.0', 'schema.json', 'widgets-1.3.0.tar.gz'), PENDING)),
      plan: noted('The GitHub Release of @acme/widgets 1.3.0 was published by hand before npm published the version: approve it on npm, and the next run records the release.'),
      title: 'does not count a release published by hand as released before npm has the version',
    },
    {
      files: onNpm(elsewhere(observedFiles(publishedFiles('1.3.0')))),
      plan: NO_FILES,
      title: 'leaves a version alone that was published before its workspace had the target',
    },
    {
      files: rejectedOnNpm(deployed(COMPLETE, PENDING)),
      plan: {
        ...noted(REJECTED),
        rejectedFiles: [SWEEP],
      },
      title: 'deletes the draft of a version npm rejected',
    },
    {
      files: rejectedOnNpm(deployed(unreleasedFiles('1.3.0'), PENDING)),
      plan: {
        ...noted(REJECTED),
        rejectedFiles: [SWEEP],
      },
      title: 'closes the open Deployment of one whose draft is gone already',
    },
    {
      files: rejectedOnNpm(
        deployed(unreleasedFiles('1.3.0'), {
          description: REJECTION_MARKER,
          state: 'failure',
        }),
      ),
      plan: noted(REJECTED),
      title: 'has nothing left to do for one whose Deployment is closed',
    },
    {
      files: observedFiles(unpublished(unreleasedFiles('1.4.0')), [], {
        ...rejectedOnNpm(unreleasedFiles('1.3.0')),
        deployment: deployed(unreleasedFiles('1.3.0'), PENDING).deployment,
      }),
      plan: {
        ...noted(REJECTED),
        fileReleases: [
          {
            ...FILE_RELEASE,
            files: ['schema.json', 'widgets-1.4.0.tar.gz'],
            npmPublished: false,
            tag: 'widgets@1.4.0',
            version: '1.4.0',
          },
        ],
        rejectedFiles: [SWEEP],
      },
      title: 'closes the open Deployment of an earlier version npm rejected',
    },
  ])('$title', (row) => {
    return Effect.gen(function* () {
      const plan = yield* plannedFiles(row);

      assert.deepStrictEqual(plan, row.plan);
    });
  });
});
