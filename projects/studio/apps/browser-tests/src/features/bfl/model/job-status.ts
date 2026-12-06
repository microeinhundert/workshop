import { LookupTable } from '@microeinhundert/effect-kit';
import { Option } from 'effect';

import type { StatusAnswer } from '#src/features/bfl/model/bfl-answers.ts';
import type { BflBehaviour } from '#src/features/bfl/model/bfl-behaviour.ts';
import type { FakeJobId } from '#src/features/bfl/model/fake-job-id.ts';

/**
 * Origin the Site downloads results from; the Site's URL guard accepts only BFL's delivery hosts.
 */
const BFL_DELIVERY_ORIGIN = 'https://delivery.bfl.ai';

/**
 * The error a failed job reports.
 */
const FAILURE = 'The fake BFL failed this generation.';

/**
 * The categories BFL's moderation flags on a moderated job.
 */
const MODERATION_REASONS = ['Violence'];

/**
 * The status of a finished job, with its image at BFL's delivery host.
 */
const readyStatus = (id: FakeJobId): StatusAnswer => {
  return {
    id,
    result: {
      sample: `${BFL_DELIVERY_ORIGIN}/results/${id}.png`,
    },
    status: 'Ready',
  };
};

/**
 * What a poll reports for a job, by the behaviour the job was submitted under. A refused submission creates no job,
 * so `insufficient-credits` only reaches a job that was accepted before the behaviour was selected, which succeeds.
 */
const STATUS_BY_BEHAVIOUR = LookupTable.make<BflBehaviour, (id: FakeJobId) => StatusAnswer>({
  failed: (id) => {
    return {
      details: {
        error: FAILURE,
      },
      id,
      status: 'Error',
    };
  },
  'insufficient-credits': (id) => {
    return readyStatus(id);
  },
  'invalid-key': (id) => {
    return readyStatus(id);
  },
  moderated: (id) => {
    return {
      details: {
        'Moderation Reasons': MODERATION_REASONS,
      },
      id,
      status: 'Content Moderated',
    };
  },
  pending: (id) => {
    return {
      id,
      status: 'Pending',
    };
  },
  success: (id) => {
    return readyStatus(id);
  },
});

/**
 * What a poll reports for a job: the status its behaviour gives it, or `Task not found` for a job the fake never
 * accepted.
 */
export const jobStatus = (id: FakeJobId, behaviour: Option.Option<BflBehaviour>): StatusAnswer => {
  return Option.match(behaviour, {
    onNone: () => {
      return {
        id,
        status: 'Task not found',
      };
    },
    onSome: (known) => {
      return STATUS_BY_BEHAVIOUR.get(known)(id);
    },
  });
};
