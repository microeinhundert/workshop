import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Struct } from 'effect';

import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { NO_FILES } from '#src/features/plan/model/files-plan.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import type { DeploymentStatus } from '#src/shared/model/github-records.ts';
import { COMPLETE, deployed, type FilesRow, noted, plannedFiles, REJECTING, SECOND_RELEASE } from '#tests/helpers/files-plan-rows.ts';
import { draftedFiles, FILE_RELEASE, observedFiles, publicationOf, unreleasedFiles } from '#tests/helpers/observed-files.ts';

/**
 * The status that records a rejection.
 */
const REJECTED: DeploymentStatus = {
  description: REJECTION_MARKER,
  state: 'failure',
};

/**
 * The tag of 1.3.0 on another commit than the run's.
 */
const ELSEWHERE = {
  commit: Option.some('c0ffee0000000000000000000000000000000002'),
  name: 'widgets@1.3.0',
};

/**
 * The rejected 1.3.0 with a draft to delete.
 */
const REJECTED_FILES = Struct.omit(publicationOf('1.3.0'), ['files']);

describe('File plan', () => {
  it.effect.each<FilesRow>([
    {
      files: observedFiles(unreleasedFiles('1.3.0')),
      plan: {
        ...NO_FILES,
        fileReleases: [FILE_RELEASE],
      },
      title: 'releases an unreleased version with all its files',
    },
    {
      files: observedFiles(draftedFiles('1.3.0', 'schema.json')),
      plan: {
        ...NO_FILES,
        fileReleases: [
          {
            ...FILE_RELEASE,
            drafted: true,
            files: ['widgets-1.3.0.tar.gz'],
          },
        ],
      },
      title: 'releases a version again with only the files its draft lacks, a half-uploaded one among them',
    },
    {
      files: observedFiles({
        ...draftedFiles('1.3.0'),
        releases: [],
      }),
      plan: {
        ...NO_FILES,
        fileReleases: [FILE_RELEASE],
      },
      title: 'releases a version again that a cut-off run only tagged',
    },
    {
      files: observedFiles({
        ...draftedFiles('1.3.0'),
        releases: [],
        tag: {
          commit: Option.some('c0ffee0000000000000000000000000000000002'),
          name: 'widgets@1.3.0',
        },
      }),
      plan: noted(
        '@acme/widgets 1.3.0 lacks schema.json, widgets-1.3.0.tar.gz on its GitHub Release, and no Deployment says a run got as far as releasing it: where the run that tagged widgets@1.3.0 was cut off, rerun it; where the tag is older than the files target, release a new version, since no run builds files for this one. GitHub reruns no run older than 30 days: release a new version then, and give this one up where that is still possible.',
      ),
      title: 'never builds the files of a version tagged on another commit, saying what helps a tag older than the target',
    },
    {
      files: deployed({
        ...draftedFiles('1.3.0', 'schema.json'),
        tag: {
          commit: Option.some('c0ffee0000000000000000000000000000000002'),
          name: 'widgets@1.3.0',
        },
      }),
      plan: noted(
        '@acme/widgets 1.3.0 still lacks widgets-1.3.0.tar.gz on its GitHub Release: rerun the run that tagged widgets@1.3.0, whose commit its files are built from. GitHub reruns no run older than 30 days: release a new version then, and give this one up where that is still possible.',
      ),
      title: 'names the run to rerun for a version of another commit whose draft lost a file',
    },
    {
      files: observedFiles({
        ...COMPLETE,
        tag: {
          commit: Option.none(),
          name: 'widgets@1.3.0',
        },
      }),
      plan: noted('@acme/widgets 1.3.0 was begun but has no tag widgets@1.3.0, so it is not published: put the tag on the commit its files are built from.'),
      title: 'neither publishes nor tags a draft with files whose tag is gone, since their commit is unknown',
    },
    {
      files: observedFiles({
        ...draftedFiles('1.3.0', 'schema.json'),
        tag: {
          commit: Option.none(),
          name: 'widgets@1.3.0',
        },
      }),
      plan: noted('@acme/widgets 1.3.0 was begun but has no tag widgets@1.3.0, so it is not published: put the tag on the commit its files are built from.'),
      title: 'never adds this commit’s files to those of a draft whose tag is gone',
    },
    {
      files: observedFiles({
        ...COMPLETE,
        releases: Array.appendAll(COMPLETE.releases, COMPLETE.releases),
      }),
      plan: noted(SECOND_RELEASE),
      title: 'never publishes a version with a second draft on its tag, saying so',
    },
    {
      files: observedFiles(COMPLETE),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'publishes a draft that carries every file',
    },
    {
      files: observedFiles({
        ...COMPLETE,
        tag: ELSEWHERE,
      }),
      plan: noted(
        '@acme/widgets 1.3.0 carries every file the configuration names today, but it is tagged on another commit and no Deployment says which files it was drafted for, so it is not published: rerun the run that tagged widgets@1.3.0. GitHub reruns no run older than 30 days: release a new version then, and give this one up where that is still possible.',
      ),
      title: 'never publishes a draft of another commit without a Deployment, since that commit may have declared more files',
    },
    {
      files: deployed({
        ...COMPLETE,
        tag: ELSEWHERE,
      }),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'publishes a draft of another commit whose Deployment says which files it was drafted for',
    },
    {
      files: deployed(COMPLETE),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'goes on with a publication cut off after its Deployment was made',
    },
    {
      files: {
        ...deployed(COMPLETE, REJECTED),
        rejected: true,
      },
      plan: {
        ...NO_FILES,
        notices: ['@acme/widgets 1.3.0 was rejected, so its files are never released.'],
        rejectedFiles: [REJECTED_FILES],
      },
      title: 'never publishes a rejected version, though every file is there, and deletes its draft',
    },
    {
      files: {
        ...deployed(unreleasedFiles('1.3.0'), REJECTED),
        rejected: true,
      },
      plan: noted('@acme/widgets 1.3.0 was rejected, so its files are never released.'),
      title: 'does nothing more about a rejected version without a draft',
    },
    {
      event: REJECTING,
      files: observedFiles(COMPLETE),
      plan: {
        ...NO_FILES,
        notices: ['@acme/widgets 1.3.0 was rejected, so its files are never released.'],
        rejectedFiles: [REJECTED_FILES],
      },
      title: 'counts the version the run’s `reject` input names as rejected before its deploy job recorded it',
    },
    {
      files: deployed(COMPLETE, {
        description: 'The environment refused it.',
        state: 'failure',
      }),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'publishes a version again whose Deployment failed without a rejection',
    },
    {
      bumped: ['@acme/widgets'],
      files: observedFiles(unreleasedFiles('1.3.0')),
      plan: noted('@acme/widgets 1.3.0 is not released while pending changesets bump @acme/widgets: the release pull request versions them, and merging it releases the new version.'),
      title: 'holds a new version back while pending changesets bump its workspace',
    },
    {
      bumped: ['@acme/widgets'],
      files: observedFiles(COMPLETE),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'publishes a complete draft though pending changesets bump its workspace',
    },
    {
      event: ReleaseEventSchema.cases.push.make({
        branch: 'feature',
      }),
      files: observedFiles(unreleasedFiles('1.3.0')),
      plan: NO_FILES,
      title: 'releases nothing on an event that releases no version',
    },
  ])('$title', (row) => {
    return Effect.gen(function* () {
      const plan = yield* plannedFiles(row);

      assert.deepStrictEqual(plan, row.plan);
    });
  });

  it.effect('never publishes a version of which no file is known, which would open the gate on nothing', () => {
    return Effect.gen(function* () {
      const plan = yield* plannedFiles({
        files: observedFiles({
          ...draftedFiles('1.3.0'),
          files: [],
        }),
      });

      assert.deepStrictEqual(plan.filePublications, []);
    });
  });
});
