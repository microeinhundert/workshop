import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import type { BflBehaviour } from '#src/features/bfl/model/bfl-behaviour.ts';
import { FakeJobIdSchema } from '#src/features/bfl/model/fake-job-id.ts';
import { jobStatus } from '#src/features/bfl/model/job-status.ts';

/**
 * The job every case polls.
 */
const JOB = FakeJobIdSchema.make('job-1');

describe('Job status', () => {
  it.each<{
    readonly behaviour: BflBehaviour;
  }>([
    {
      behaviour: 'insufficient-credits',
    },
    {
      behaviour: 'invalid-key',
    },
  ])('reports a job accepted before $behaviour was selected as ready, since a refusal only reaches new submissions', ({ behaviour }) => {
    const status = jobStatus(JOB, Option.some(behaviour));

    assert.deepStrictEqual(status, {
      id: JOB,
      result: {
        sample: 'https://delivery.bfl.ai/results/job-1.png',
      },
      status: 'Ready',
    });
  });

  it('reports a job the fake never accepted as not found', () => {
    assert.deepStrictEqual(jobStatus(JOB, Option.none()), {
      id: JOB,
      status: 'Task not found',
    });
  });
});
