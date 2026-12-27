import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Cause, Effect, Exit, Option, Record, String } from 'effect';

import { groupOf, type JobOutcomes, jobsBefore, jobsOfWorkflow, type RunSoFar, shippedJob, shippedJobs, type ShippedJobs, startedBy } from '#tests/helpers/shipped-jobs.ts';

/**
 * The plan job's outputs of a run that releases nothing and has one deploy and one Pages leg.
 */
const NOTHING_RELEASED = {
  deploy: '[{"lane":"prod","target":"@acme/widgets"}]',
  files: '[]',
  pages: '[{"lane":"prod","target":"@acme/site"}]',
  publish: '[]',
  releases: 'false',
};

/**
 * How the jobs before deploy end in a run that releases nothing: the plan succeeds and every job after it is skipped.
 */
const RELEASE_SKIPPED: JobOutcomes = {
  build: 'skipped',
  files: 'skipped',
  plan: 'success',
  publish: 'skipped',
  release: 'skipped',
  verify: 'skipped',
};

/**
 * The shipped jobs with the status check functions taken out of the deploy job's `if`.
 */
const withoutStatusFunction = (jobs: ShippedJobs): ShippedJobs => {
  return Record.map(jobs, (job, key) => {
    if (key !== 'deploy') {
      return job;
    }

    return {
      ...job,
      if: String.replaceAll(job.if ?? '', '!failure() && !cancelled() && ', ''),
    };
  });
};

layer(NodeServices.layer)('The shipped workflow’s jobs', (it) => {
  it.effect('starts the deploy job behind skipped jobs, since its `if` holds a status check function', () => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const starts = yield* startedBy(jobs, 'deploy', {
        outcomes: RELEASE_SKIPPED,
        outputs: NOTHING_RELEASED,
      });

      assert.isTrue(starts);
    });
  });

  it.effect('skips a job behind a skipped job once its `if` holds no status check function', () => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const starts = yield* startedBy(withoutStatusFunction(jobs), 'deploy', {
        outcomes: RELEASE_SKIPPED,
        outputs: NOTHING_RELEASED,
      });

      assert.isFalse(starts);
    });
  });

  it.effect('skips a job whose plan output says there is nothing to do, whatever the jobs before it did', () => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const starts = yield* startedBy(jobs, 'deploy', {
        outcomes: RELEASE_SKIPPED,
        outputs: {
          ...NOTHING_RELEASED,
          deploy: '[]',
        },
      });

      assert.isFalse(starts);
    });
  });

  it.effect('starts every job a run with only files needs, and neither the publish nor the Pages job', () => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const run: RunSoFar = {
        outcomes: {
          build: 'success',
          files: 'skipped',
          plan: 'success',
          publish: 'skipped',
          release: 'success',
          verify: 'success',
        },
        outputs: {
          ...NOTHING_RELEASED,
          pages: '[]',
          releases: 'true',
        },
      };

      const starts = yield* Effect.all(
        {
          build: startedBy(jobs, 'build', run),
          deploy: startedBy(jobs, 'deploy', run),
          files: startedBy(jobs, 'files', run),
          pages: startedBy(jobs, 'pages', run),
          publish: startedBy(jobs, 'publish', run),
          release: startedBy(jobs, 'release', run),
          verify: startedBy(jobs, 'verify', run),
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(starts, {
        build: true,
        deploy: true,
        files: false,
        pages: false,
        publish: false,
        release: true,
        verify: true,
      });
    });
  });

  it.effect('releases and publishes no files behind a failed build job', () => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const run: RunSoFar = {
        outcomes: {
          build: 'failure',
          files: 'skipped',
          plan: 'success',
          publish: 'skipped',
          release: 'skipped',
          verify: 'success',
        },
        outputs: {
          ...NOTHING_RELEASED,
          pages: '[]',
          releases: 'true',
        },
      };

      const release = yield* startedBy(jobs, 'release', run);
      const deploy = yield* startedBy(jobs, 'deploy', run);

      assert.deepStrictEqual([release, deploy], [false, false]);
    });
  });

  it.effect('skips the release, deploy and Pages jobs behind a failed publish job', () => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const outputs = {
        ...NOTHING_RELEASED,
        publish: '[{"lane":"prod","target":"@acme/widgets"}]',
        releases: 'true',
      };

      const release = yield* startedBy(jobs, 'release', {
        outcomes: {
          build: 'success',
          files: 'skipped',
          plan: 'success',
          publish: 'failure',
          verify: 'success',
        },
        outputs,
      });

      const behindRelease: RunSoFar = {
        outcomes: {
          build: 'success',
          files: 'skipped',
          plan: 'success',
          publish: 'failure',
          release: 'skipped',
          verify: 'success',
        },
        outputs,
      };

      const deploy = yield* startedBy(jobs, 'deploy', behindRelease);
      const pages = yield* startedBy(jobs, 'pages', behindRelease);

      assert.deepStrictEqual([release, deploy, pages], [false, false, false]);
    });
  });

  it.effect('starts the Pages job though the deploy job failed, which it does not need', () => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const starts = yield* startedBy(jobs, 'pages', {
        outcomes: {
          ...RELEASE_SKIPPED,
          deploy: 'failure',
        },
        outputs: NOTHING_RELEASED,
      });

      assert.notInclude(jobsBefore(jobs, 'pages'), 'deploy');
      assert.isTrue(starts);
    });
  });

  it.effect('names a matrix leg’s concurrency group after the repository, the configuration, the target and the lane', () => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();
      const deploy = yield* shippedJob(jobs, 'deploy');
      const build = yield* shippedJob(jobs, 'build');
      const verify = yield* shippedJob(jobs, 'verify');

      const values = {
        'github.repository': 'acme/widgets',
        'inputs.config': 'release.config.ts',
        'matrix.lane': 'prod',
        'matrix.target': '@acme/widgets',
      };

      const legGroup = yield* groupOf(deploy, values);
      const releaseGroup = yield* groupOf(build, values);
      const none = yield* groupOf(verify, values);

      assert.deepStrictEqual(
        legGroup,
        Option.some({
          name: 'release-kit-acme/widgets-release.config.ts-@acme/widgets-prod',
          queue: 'max',
        }),
      );
      assert.deepStrictEqual(
        releaseGroup,
        Option.some({
          name: 'release-kit-acme/widgets-release.config.ts-release',
          queue: 'max',
        }),
      );
      assert.deepStrictEqual(none, Option.none());
    });
  });

  it.effect('names the file and the quoting fix where the workflow holds a plain scalar with a colon and a space', () => {
    return Effect.gen(function* () {
      const exit = yield* Effect.exit(jobsOfWorkflow('jobs:\n  plan:\n    if: github.event_name == x: y\n', 'workflow/release-kit.yml'));
      const message = Exit.isFailure(exit) ? Cause.pretty(exit.cause) : '';

      assert.include(message, 'workflow/release-kit.yml');
      assert.include(message, 'Invalid colon in plain scalar');
      assert.include(message, 'quote');
    });
  });

  it.effect('names the file where the workflow is YAML but holds no jobs', () => {
    return Effect.gen(function* () {
      const exit = yield* Effect.exit(jobsOfWorkflow('name: release-kit\n', 'workflow/release-kit.yml'));
      const message = Exit.isFailure(exit) ? Cause.pretty(exit.cause) : '';

      assert.include(message, 'The shipped workflow workflow/release-kit.yml holds no jobs');
    });
  });
});
