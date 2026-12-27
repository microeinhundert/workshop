import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import type { ObservedFiles, ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { NO_FILES } from '#src/features/plan/model/file-work.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import type { DeploymentStatus } from '#src/shared/model/github-records.ts';
import { type FilesRow, noted, plannedFiles } from '#tests/helpers/file-plan-rows.ts';
import { draftedFiles, FILE_RELEASE, FILES_PUBLISHED, filesDeployment, observedFiles, publicationOf, publishedFiles, unreleasedFiles } from '#tests/helpers/observed-files.ts';

/**
 * 1.3.0 tagged and drafted with every file.
 */
const COMPLETE = draftedFiles('1.3.0', 'schema.json', 'widgets-1.3.0.tar.gz');

/**
 * 1.3.0 published with every file.
 */
const PUBLISHED = publishedFiles('1.3.0', 'schema.json', 'widgets-1.3.0.tar.gz');

/**
 * 1.3.0 observed with its Deployment into `prod`, whose statuses are given, newest first.
 */
const deployed = (version: ObservedFilesVersion, ...statuses: readonly DeploymentStatus[]): ObservedFiles => {
  const deployment = filesDeployment('1.3.0', statuses);

  return observedFiles(
    {
      ...version,
      deployment: Option.some(deployment),
    },
    [deployment],
  );
};

/**
 * What the plan says of 1.3.0 with two GitHub Releases on its tag.
 */
const SECOND_RELEASE = "@acme/widgets 1.3.0 has 2 GitHub Releases on widgets@1.3.0, so it is not published: delete the extra ones, keeping the one that is this release's.";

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
      plan: noted('@acme/widgets 1.3.0 still lacks schema.json, widgets-1.3.0.tar.gz on its GitHub Release: rerun the run that tagged widgets@1.3.0, whose commit its files are built from.'),
      title: 'never builds the files of a version tagged on another commit',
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
      files: deployed({
        ...COMPLETE,
        releases: Array.appendAll(publishedFiles('1.3.0', 'schema.json').releases, COMPLETE.releases),
      }),
      plan: noted(SECOND_RELEASE),
      title: 'takes no file of a second draft for one of the published release',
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
      files: deployed(COMPLETE),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'goes on with a publication cut off after its Deployment was made',
    },
    {
      files: deployed(PUBLISHED),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'finishes a publication cut off before its Deployment succeeded',
    },
    {
      files: deployed(PUBLISHED, FILES_PUBLISHED),
      plan: NO_FILES,
      title: 'does nothing about a finished release',
    },
    {
      files: observedFiles(publishedFiles('1.3.0')),
      plan: NO_FILES,
      title: 'leaves a version alone that was published before its workspace had the target',
    },
    {
      files: deployed(publishedFiles('1.3.0', 'schema.json')),
      plan: noted('@acme/widgets 1.3.0 is published without widgets-1.3.0.tar.gz, and nothing is attached to a published GitHub Release: release a new version, which carries every file.'),
      title: 'changes nothing of a release published without a file, saying so',
    },
    {
      files: {
        ...deployed(COMPLETE, {
          description: REJECTION_MARKER,
          state: 'failure',
        }),
        rejected: true,
      },
      plan: noted('@acme/widgets 1.3.0 was rejected, so its files are never released.'),
      title: 'never publishes a rejected version, though every file is there',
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
