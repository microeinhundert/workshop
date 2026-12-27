import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { groupOf, type JobOutcome, shippedJob, shippedJobs, startedBy } from '#tests/helpers/shipped-jobs.ts';

/**
 * The plan job's outputs of a run that stages a package and builds release files on a runner of their own.
 */
const FILES_AND_PACKAGE = {
  deploy: '[{"lane":"prod","target":"@acme/widgets"}]',
  files: '[{"artifact":"release-kit-files-widgets+macos-26","runner":["macos-26"],"target":"widgets"}]',
  pages: '[]',
  publish: '[{"lane":"prod","target":"@acme/widgets"}]',
  releases: 'true',
};

layer(NodeServices.layer)('The shipped workflow’s files job', (it) => {
  it.effect.each<{
    readonly build: JobOutcome;
    readonly files: JobOutcome;
    readonly starts: boolean;
    readonly title: string;
  }>([
    {
      build: 'success',
      files: 'success',
      starts: true,
      title: 'starts the publish job once the build and the files jobs succeeded',
    },
    {
      build: 'success',
      files: 'skipped',
      starts: true,
      title: 'starts the publish job behind a skipped files job, as a run with no such file has it',
    },
    {
      build: 'success',
      files: 'failure',
      starts: false,
      title: 'skips the publish job behind a failed files job',
    },
    {
      build: 'success',
      files: 'cancelled',
      starts: false,
      title: 'skips the publish job behind a files job cancelled at its limit',
    },
    {
      build: 'failure',
      files: 'success',
      starts: false,
      title: 'skips the publish job behind a failed build job',
    },
    {
      build: 'skipped',
      files: 'skipped',
      starts: false,
      title: 'skips the publish job behind a skipped build job',
    },
  ])('$title', ({ build, files, starts }) => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const isStarted = yield* startedBy(jobs, 'publish', {
        outcomes: {
          build,
          files,
          plan: 'success',
          verify: 'success',
        },
        outputs: FILES_AND_PACKAGE,
      });

      assert.strictEqual(isStarted, starts);
    });
  });

  it.effect('skips the release job behind a failed files job, though the publish job between them was skipped', () => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const starts = yield* startedBy(jobs, 'release', {
        outcomes: {
          build: 'success',
          files: 'failure',
          plan: 'success',
          publish: 'skipped',
          verify: 'success',
        },
        outputs: FILES_AND_PACKAGE,
      });

      assert.isFalse(starts);
    });
  });

  it.effect.each([
    {
      files: FILES_AND_PACKAGE.files,
      starts: true,
      title: 'starts where the plan job hands it a matrix',
    },
    {
      files: '[]',
      starts: false,
      title: 'is skipped where its matrix is empty',
    },
  ])('$title', ({ files, starts }) => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const isStarted = yield* startedBy(jobs, 'files', {
        outcomes: {
          plan: 'success',
          verify: 'success',
        },
        outputs: {
          ...FILES_AND_PACKAGE,
          files,
        },
      });

      assert.strictEqual(isStarted, starts);
    });
  });

  it.effect('names no concurrency group, so that no leg waits for or cancels another', () => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();
      const files = yield* shippedJob(jobs, 'files');

      const group = yield* groupOf(files, {});

      assert.deepStrictEqual(group, Option.none());
    });
  });
});
