import { Schema } from 'effect';

/**
 * BFL's answer to a credits read, which the Site uses to verify a key.
 */
export const CreditsAnswerSchema = Schema.Struct({ credits: Schema.Finite });

/**
 * BFL's answer to an accepted submission: the job and the URL its status is polled at.
 */
export const SubmissionAnswerSchema = Schema.Struct({ id: Schema.String, pollingUrl: Schema.String }).pipe(Schema.encodeKeys({ pollingUrl: 'polling_url' }));

/**
 * BFL's `get_result` answer for a finished job: the URL its image is delivered from.
 */
export const ReadyAnswerSchema = Schema.Struct({ id: Schema.String, result: Schema.Struct({ sample: Schema.String }), status: Schema.tag('Ready') });
