import { Schema } from 'effect';

import { FakeJobIdSchema } from '#src/features/bfl/model/fake-job-id.ts';

/**
 * BFL's answer to a credits read, which the Site uses to verify a key.
 */
export const CreditsAnswerSchema = Schema.Struct({
  credits: Schema.Finite,
});

/**
 * BFL's answer to a request it refuses: the reason.
 */
export const RefusalAnswerSchema = Schema.Struct({
  detail: Schema.String,
});

/**
 * BFL's answer to an accepted submission: the job and the URL its status is polled at.
 */
export const SubmissionAnswerSchema = Schema.Struct({
  id: FakeJobIdSchema,
  pollingUrl: Schema.String,
}).pipe(
  Schema.encodeKeys({
    pollingUrl: 'polling_url',
  }),
);

/**
 * BFL's `get_result` answer: the job's status, with the URL its image is delivered from once it is ready, the error
 * once it failed and the categories its moderation flagged once it was moderated.
 */
export const StatusAnswerSchema = Schema.Struct({
  details: Schema.optionalKey(
    Schema.Union([
      Schema.Struct({
        error: Schema.String,
      }),
      Schema.Struct({
        'Moderation Reasons': Schema.Array(Schema.String),
      }),
    ]),
  ),
  id: FakeJobIdSchema,
  result: Schema.optionalKey(
    Schema.Struct({
      sample: Schema.String,
    }),
  ),
  status: Schema.Literals(['Ready', 'Pending', 'Error', 'Content Moderated', 'Task not found']),
});

/**
 * BFL's `get_result` answer.
 */
export type StatusAnswer = typeof StatusAnswerSchema.Type;
