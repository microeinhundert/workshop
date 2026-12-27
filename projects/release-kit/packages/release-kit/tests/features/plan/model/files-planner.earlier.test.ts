import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Struct } from 'effect';

import type { ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { NO_FILES } from '#src/features/plan/model/files-plan.ts';
import type { DeploymentStatus } from '#src/shared/model/github-records.ts';
import { type FilesRow, plannedFiles } from '#tests/helpers/files-plan-rows.ts';
import { draftedFiles, FILE_RELEASE, FILES_CONFIG, FILES_PUBLISHED, filesDeployment, observedFiles, publicationOf, publishedFiles, unreleasedFiles } from '#tests/helpers/observed-files.ts';

/**
 * The open Deployment of 1.2.0 into `prod`.
 */
const EARLIER_DEPLOYMENT = filesDeployment('1.2.0', []);

/**
 * 1.2.0 as a run left it before its publication ended: its Deployment open, its draft carrying the given files.
 */
const earlierWith = (...attached: readonly string[]): ObservedFilesVersion => {
  return {
    ...draftedFiles('1.2.0', ...attached),
    deployment: Option.some(EARLIER_DEPLOYMENT),
  };
};

/**
 * 1.2.0 with every file on its draft.
 */
const COMPLETE = earlierWith('schema.json', 'widgets-1.2.0.tar.gz');

/**
 * The status GitHub gives a successful Deployment once a newer one of its environment succeeds.
 */
const SUPERSEDED: DeploymentStatus = {
  description: '',
  state: 'inactive',
};

/**
 * The Deployment of 1.2.0 that records its rejection.
 */
const REJECTED_DEPLOYMENT = filesDeployment('1.2.0', [
  {
    description: REJECTION_MARKER,
    state: 'failure',
  },
]);

describe('File plan: earlier versions', () => {
  it.effect.each<FilesRow>([
    {
      files: observedFiles(unreleasedFiles('1.3.0'), [EARLIER_DEPLOYMENT], COMPLETE),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.2.0')],
        fileReleases: [FILE_RELEASE],
      },
      title: 'finishes an earlier version beside the release of a newer one, neither waiting for the other',
    },
    {
      files: observedFiles(draftedFiles('1.3.0', 'schema.json', 'widgets-1.3.0.tar.gz'), [EARLIER_DEPLOYMENT], COMPLETE),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.2.0'), publicationOf('1.3.0')],
      },
      title: 'publishes the older of two complete versions first, so that the newer one ends as the intended release',
    },
    {
      files: observedFiles(
        {
          ...publishedFiles('1.3.0', 'schema.json', 'widgets-1.3.0.tar.gz'),
          deployment: Option.some(filesDeployment('1.3.0', [FILES_PUBLISHED])),
        },
        [filesDeployment('1.3.0', [FILES_PUBLISHED]), EARLIER_DEPLOYMENT],
        COMPLETE,
      ),
      plan: {
        ...NO_FILES,
        filePublications: [
          {
            ...publicationOf('1.2.0'),
            newer: '1.3.0',
          },
        ],
      },
      title: 'publishes an earlier version late, naming the newer one its lane intends since',
    },
    {
      files: observedFiles(
        {
          ...publishedFiles('1.3.0', 'schema.json', 'widgets-1.3.0.tar.gz'),
          deployment: Option.some(filesDeployment('1.3.0', [SUPERSEDED, FILES_PUBLISHED])),
        },
        [filesDeployment('1.1.0', [FILES_PUBLISHED]), filesDeployment('1.3.0', [SUPERSEDED, FILES_PUBLISHED]), EARLIER_DEPLOYMENT],
        COMPLETE,
      ),
      plan: {
        ...NO_FILES,
        filePublications: [
          {
            ...publicationOf('1.2.0'),
            newer: '1.3.0',
          },
        ],
      },
      title: 'counts the newest version released as the lane’s, whichever Deployment was made last',
    },
    {
      files: observedFiles(
        {
          ...publishedFiles('1.3.0', 'schema.json', 'widgets-1.3.0.tar.gz'),
          deployment: Option.some(filesDeployment('1.3.0', [])),
        },
        [filesDeployment('1.3.0', []), EARLIER_DEPLOYMENT],
        COMPLETE,
      ),
      plan: {
        ...NO_FILES,
        filePublications: [
          {
            ...publicationOf('1.2.0'),
            newer: '1.3.0',
          },
          publicationOf('1.3.0'),
        ],
      },
      title: 'counts a newer version that is published before its Deployment says so, so that it keeps the latest badge',
    },
    {
      files: observedFiles(publishedFiles('1.3.0', 'schema.json', 'widgets-1.3.0.tar.gz'), [EARLIER_DEPLOYMENT], COMPLETE),
      plan: {
        ...NO_FILES,
        filePublications: [
          {
            ...publicationOf('1.2.0'),
            newer: '1.3.0',
          },
          publicationOf('1.3.0'),
        ],
      },
      title: 'counts a newer version whose draft a person published before it had a Deployment',
    },
    {
      files: observedFiles(publishedFiles('1.3.0'), [EARLIER_DEPLOYMENT], COMPLETE),
      plan: {
        ...NO_FILES,
        filePublications: [
          {
            ...publicationOf('1.2.0'),
            newer: '1.3.0',
          },
        ],
      },
      title: 'counts a newer version published without any of the files, which has the badge all the same',
    },
    {
      config: {
        ...FILES_CONFIG,
        lanes: {
          next: {
            approval: false,
            source: 'release',
          },
          prod: {
            approval: false,
            source: 'release',
          },
        },
      },
      files: observedFiles(
        {
          ...publishedFiles('1.3.0', 'schema.json', 'widgets-1.3.0.tar.gz'),
          deployment: Option.some(filesDeployment('1.3.0', [], 'next')),
        },
        [filesDeployment('1.3.0', [], 'next'), EARLIER_DEPLOYMENT],
        COMPLETE,
      ),
      plan: {
        ...NO_FILES,
        filePublications: [
          publicationOf('1.2.0'),
          {
            ...publicationOf('1.3.0'),
            lane: 'next',
          },
        ],
      },
      title: 'counts no newer version published in another lane',
    },
    {
      files: observedFiles(unreleasedFiles('1.3.0'), [REJECTED_DEPLOYMENT], {
        ...COMPLETE,
        deployment: Option.some(REJECTED_DEPLOYMENT),
        rejected: true,
      }),
      plan: {
        ...NO_FILES,
        fileReleases: [FILE_RELEASE],
        notices: ['@acme/widgets 1.2.0 was rejected, so its files are never released.'],
        rejectedFiles: [Struct.omit(publicationOf('1.2.0'), ['files'])],
      },
      title: 'deletes the draft left of an earlier version that was rejected',
    },
    {
      files: observedFiles(unreleasedFiles('1.3.0'), [REJECTED_DEPLOYMENT], {
        ...unreleasedFiles('1.2.0'),
        deployment: Option.some(REJECTED_DEPLOYMENT),
        rejected: true,
      }),
      plan: {
        ...NO_FILES,
        fileReleases: [FILE_RELEASE],
      },
      title: 'says nothing of an earlier rejected version of which nothing is left',
    },
    {
      files: observedFiles(unreleasedFiles('1.3.0'), [EARLIER_DEPLOYMENT], earlierWith('schema.json')),
      plan: {
        ...NO_FILES,
        fileReleases: [FILE_RELEASE],
        notices: [
          '@acme/widgets 1.2.0 still lacks widgets-1.2.0.tar.gz on its GitHub Release: rerun the run that tagged widgets@1.2.0, whose commit its files are built from. GitHub reruns no run older than 30 days: release a new version then, and give this one up where that is still possible.',
        ],
      },
      title: 'never builds an earlier version’s files from a later commit, saying what it lacks',
    },
    {
      files: observedFiles(unreleasedFiles('1.3.0'), [EARLIER_DEPLOYMENT], {
        ...COMPLETE,
        tag: {
          commit: Option.none(),
          name: 'widgets@1.2.0',
        },
      }),
      plan: {
        ...NO_FILES,
        fileReleases: [FILE_RELEASE],
        notices: ['@acme/widgets 1.2.0 was begun but has no tag widgets@1.2.0, so it is not published: put the tag on the commit its files are built from.'],
      },
      title: 'publishes no earlier version whose tag is gone, saying so',
    },
    {
      files: observedFiles(unreleasedFiles('1.3.0'), [EARLIER_DEPLOYMENT], {
        ...COMPLETE,
        releases: Array.appendAll(COMPLETE.releases, COMPLETE.releases),
      }),
      plan: {
        ...NO_FILES,
        fileReleases: [FILE_RELEASE],
        notices: ["@acme/widgets 1.2.0 has 2 GitHub Releases on widgets@1.2.0, so it is not published: delete the extra ones, keeping the one that is this release's."],
      },
      title: 'publishes neither of two drafts on an earlier version’s tag, saying so',
    },
  ])('$title', (row) => {
    return Effect.gen(function* () {
      const plan = yield* plannedFiles(row);

      assert.deepStrictEqual(plan, row.plan);
    });
  });
});
