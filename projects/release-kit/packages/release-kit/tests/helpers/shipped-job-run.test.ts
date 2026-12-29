import { assert, layer } from '@effect/vitest';
import { Array, Deferred, Effect, Exit, Fiber, Predicate, Record, Ref, Struct } from 'effect';

import { makeWorld } from '#tests/helpers/fake-world.ts';
import { PUSH_TO_MAIN } from '#tests/helpers/release-scenario.ts';
import { inShippedJob } from '#tests/helpers/shipped-job-run.ts';
import { shippedJobs, type ShippedJobs } from '#tests/helpers/shipped-jobs.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * The matrix entry of a publish, deploy or `pages` leg.
 */
const LEG = {
  'matrix.lane': 'prod',
  'matrix.target': '@acme/widgets',
};

/**
 * The shipped jobs whose groups keep one job waiting, as GitHub does by default.
 */
const withoutQueue = (jobs: ShippedJobs): ShippedJobs => {
  return Record.map(jobs, (job) => {
    if (Predicate.isUndefined(job.concurrency)) {
      return job;
    }

    return {
      ...job,
      concurrency: Struct.pick(job.concurrency, ['group']),
    };
  });
};

/**
 * Which of three runs' jobs of a key did their work, in order, where the second and
 * the third came while the first was at it, and how many of the three were cancelled.
 */
const contended = Effect.fnUntraced(function* (jobs: ShippedJobs, key: string) {
  const world = yield* makeWorld();
  const finish = yield* Deferred.make<void>();
  const worked = yield* Ref.make<readonly string[]>([]);

  const started = yield* Effect.forEach(
    ['run-1', 'run-2', 'run-3'],
    (run) => {
      const work = Effect.andThen(Ref.update(worked, Array.append(run)), Deferred.await(finish));

      return work.pipe(
        inShippedJob(
          {
            jobs,
            run: {
              configFlag: 'release.config.ts',
              event: PUSH_TO_MAIN,
            },
            world,
          },
          key,
          LEG,
        ),
        Effect.forkChild({
          startImmediately: true,
        }),
      );
    },
    {
      concurrency: 1,
    },
  );

  yield* Deferred.succeed(finish, undefined);

  const exits = yield* Effect.forEach(started, Fiber.await, {
    concurrency: 1,
  });

  return {
    cancelled: Array.filter(exits, Exit.hasInterrupts).length,
    worked: yield* Ref.get(worked),
  };
});

layer(SCENARIO_SERVICES)('A shipped job that waits for its concurrency group', (it) => {
  it.effect.each<{
    readonly key: string;
  }>([
    {
      key: 'plan',
    },
    {
      key: 'release-pr',
    },
    {
      key: 'build',
    },
    {
      key: 'publish',
    },
    {
      key: 'release',
    },
    {
      key: 'deploy',
    },
    {
      key: 'pages',
    },
  ])('does its work in its turn, though later runs wait behind it: $key', ({ key }) => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const { cancelled, worked } = yield* contended(jobs, key);

      assert.deepStrictEqual(worked, ['run-1', 'run-2', 'run-3']);
      assert.strictEqual(cancelled, 0);
    });
  });

  it.effect('is cancelled by the next one where its group keeps one job waiting', () => {
    return Effect.gen(function* () {
      const jobs = yield* shippedJobs();

      const { cancelled, worked } = yield* contended(withoutQueue(jobs), 'release');

      assert.deepStrictEqual(worked, ['run-1', 'run-3']);
      assert.strictEqual(cancelled, 1);
    });
  });
});
