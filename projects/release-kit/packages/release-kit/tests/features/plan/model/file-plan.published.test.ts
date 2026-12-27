import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { NO_FILES } from '#src/features/plan/model/file-work.ts';
import { COMPLETE, deployed, type FilesRow, noted, plannedFiles, REJECTING, SECOND_RELEASE } from '#tests/helpers/file-plan-rows.ts';
import { FILES_PUBLISHED, observedFiles, publicationOf, publishedFiles } from '#tests/helpers/observed-files.ts';

/**
 * 1.3.0 published with every file.
 */
const PUBLISHED = publishedFiles('1.3.0', 'schema.json', 'widgets-1.3.0.tar.gz');

describe('File plan of a published version', () => {
  it.effect.each<FilesRow>([
    {
      files: deployed({
        ...COMPLETE,
        releases: Array.appendAll(publishedFiles('1.3.0', 'schema.json').releases, COMPLETE.releases),
      }),
      plan: noted(SECOND_RELEASE),
      title: 'takes no file of a second draft for one of the published release',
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
      files: observedFiles(PUBLISHED),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'finishes a version a person published with every file before a Deployment was made of it',
    },
    {
      files: observedFiles({
        ...PUBLISHED,
        tag: {
          commit: Option.some('c0ffee0000000000000000000000000000000002'),
          name: 'widgets@1.3.0',
        },
      }),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
        notices: ['@acme/widgets 1.3.0 was published by hand from another commit, before a Deployment said which files it was drafted for: it is recorded as released with those the configuration names today, though that commit may have named more.'],
      },
      title: 'says what is not known of a version of another commit a person published before it had a Deployment',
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
      files: observedFiles(publishedFiles('1.3.0', 'schema.json')),
      plan: noted('@acme/widgets 1.3.0 is published without widgets-1.3.0.tar.gz, and nothing is attached to a published GitHub Release: release a new version, which carries every file.'),
      title: 'says so of a release published without a file before a Deployment was made of it',
    },
    {
      event: REJECTING,
      files: deployed(PUBLISHED),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'finishes a published version its run’s `reject` input names, which no rejection undoes',
    },
    {
      files: deployed(PUBLISHED, {
        description: 'Set by hand.',
        state: 'error',
      }),
      plan: {
        ...NO_FILES,
        filePublications: [publicationOf('1.3.0')],
      },
      title: 'finishes a published version whose Deployment ended in an error, never taking it for one older than the target',
    },
    {
      files: deployed(PUBLISHED, {
        description: 'Superseded.',
        state: 'inactive',
      }),
      plan: NO_FILES,
      title: 'does nothing about a version published after a newer one',
    },
  ])('$title', (row) => {
    return Effect.gen(function* () {
      const plan = yield* plannedFiles(row);

      assert.deepStrictEqual(plan, row.plan);
    });
  });
});
