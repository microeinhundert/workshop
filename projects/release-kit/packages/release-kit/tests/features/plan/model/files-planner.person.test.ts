import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import type { ObservedFiles, ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { NO_FILES } from '#src/features/plan/model/files-plan.ts';
import { COMPLETE, type FilesRow, noted, plannedFiles } from '#tests/helpers/files-plan-rows.ts';
import { draftedFiles, FILE_RELEASE, FILES_PUBLISHED, filesDeployment, observedFiles, publishedFiles, unreleasedFiles } from '#tests/helpers/observed-files.ts';
import { handmadeDeployment, handmadePublication, handmadeVersion, waitingArchive } from '#tests/helpers/person-files.ts';

/**
 * 1.3.0's tag on a commit the run is not on.
 */
const ELSEWHERE: ObservedFilesVersion['tag'] = {
  commit: Option.some('c0ffee0000000000000000000000000000000000'),
  name: 'widgets@1.3.0',
};

/**
 * A version whose archive a person builds, tagged on another commit than the run's, with its open Deployment.
 */
const waitingElsewhere = (observed: ObservedFilesVersion): ObservedFiles => {
  const deployment = handmadeDeployment('1.3.0');

  return observedFiles(
    {
      ...handmadeVersion(observed),
      deployment: Option.some(deployment),
      tag: ELSEWHERE,
    },
    [deployment],
  );
};

describe('File plan: files a person builds', () => {
  it.effect.each<FilesRow>([
    {
      files: observedFiles(handmadeVersion(unreleasedFiles('1.3.0'))),
      plan: {
        ...NO_FILES,
        fileReleases: [
          {
            ...FILE_RELEASE,
            awaited: ['widgets-1.3.0.tar.gz'],
            files: ['schema.json'],
          },
        ],
      },
      title: 'releases a version with the files the workflow builds, awaiting the person’s',
    },
    {
      files: observedFiles(handmadeVersion(draftedFiles('1.3.0', 'schema.json'))),
      plan: {
        ...NO_FILES,
        fileReleases: [
          {
            ...FILE_RELEASE,
            awaited: ['widgets-1.3.0.tar.gz'],
            drafted: true,
            files: [],
          },
        ],
      },
      title: 'builds nothing again on the released commit where only the person’s file is lacking, and still settles the version',
    },
    {
      files: observedFiles(handmadeVersion(unreleasedFiles('1.3.0')), [filesDeployment('1.4.0', [FILES_PUBLISHED])]),
      plan: {
        ...NO_FILES,
        fileReleases: [
          {
            ...FILE_RELEASE,
            awaited: ['widgets-1.3.0.tar.gz'],
            files: ['schema.json'],
            newer: '1.4.0',
          },
        ],
      },
      title: 'names the newer version its lane has in a release, which the job may find complete',
    },
    {
      files: waitingElsewhere(draftedFiles('1.3.0', 'schema.json')),
      plan: {
        ...NO_FILES,
        waitingFiles: [waitingArchive('1.3.0')],
      },
      title: 'lists a version of another commit that waits for a person, asking for no rerun',
    },
    {
      files: waitingElsewhere(draftedFiles('1.3.0')),
      plan: {
        ...noted(
          '@acme/widgets 1.3.0 still lacks schema.json on its GitHub Release: rerun the run that tagged widgets@1.3.0, whose commit its files are built from. GitHub reruns no run older than 30 days: release a new version then, and give this one up where that is still possible.',
        ),
        waitingFiles: [waitingArchive('1.3.0')],
      },
      title: 'tells a file of the workflow from the person’s where a version of another commit lacks both',
    },
    {
      files: observedFiles(
        handmadeVersion(unreleasedFiles('1.4.0')),
        [handmadeDeployment('1.3.0')],
        handmadeVersion({
          ...draftedFiles('1.3.0', 'schema.json'),
          deployment: Option.some(handmadeDeployment('1.3.0')),
        }),
      ),
      plan: {
        ...NO_FILES,
        fileReleases: [
          {
            ...FILE_RELEASE,
            awaited: ['widgets-1.4.0.tar.gz'],
            files: ['schema.json'],
            tag: 'widgets@1.4.0',
            version: '1.4.0',
          },
        ],
        waitingFiles: [waitingArchive('1.3.0')],
      },
      title: 'releases the next version while an earlier one still waits for a person',
    },
    {
      files: waitingElsewhere(COMPLETE),
      plan: {
        ...NO_FILES,
        filePublications: [handmadePublication('1.3.0')],
      },
      title: 'publishes a version of another commit once the person’s file is attached',
    },
    {
      files: waitingElsewhere(publishedFiles('1.3.0', 'schema.json')),
      plan: noted('@acme/widgets 1.3.0 is published without widgets-1.3.0.tar.gz, and nothing is attached to a published GitHub Release: release a new version, which carries every file.'),
      title: 'asks nobody for a file a published release can no longer take',
    },
    {
      files: {
        ...waitingElsewhere(draftedFiles('1.3.0', 'schema.json')),
        rejected: true,
      },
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
      title: 'deletes the draft of a version given up while it waited',
    },
  ])('$title', (row) => {
    return Effect.gen(function* () {
      const plan = yield* plannedFiles(row);

      assert.deepStrictEqual(plan, row.plan);
    });
  });
});
