import { bodyText, type RequestsMatching } from '@studio/test-kit/fetch-stub.ts';
import { Array, Effect, Schema } from 'effect';

import { BflSubmissionBodySchema } from '#src/features/generations/api/bfl-requests.ts';
import { BFL_SUBMIT_URL } from '#tests/helpers/bfl-api.ts';

/**
 * Decodes the JSON body of a paid BFL submission through the provider adapter's wire schema.
 */
const decodeSubmission = Schema.decodeUnknownEffect(Schema.fromJsonString(BflSubmissionBodySchema));

/**
 * The bodies of every paid BFL submission so far, oldest first.
 */
export type Submissions = Effect.Effect<readonly (typeof BflSubmissionBodySchema.Type)[], Schema.SchemaError>;

/**
 * Decodes the bodies of every paid BFL submission so far, oldest first.
 */
export const createSubmissions = (requests: RequestsMatching): Submissions => {
  return Effect.suspend(() => {
    return Effect.forEach(
      requests(BFL_SUBMIT_URL),
      (captured) => {
        return decodeSubmission(bodyText(captured.init?.body));
      },
      {
        concurrency: 1,
      },
    );
  });
};

/**
 * The parsed body of the first or the most recent paid BFL submission; the fixture dies loudly when nothing was
 * submitted.
 */
export const submission = Effect.fn('submission')(function* (
  fixture: {
    readonly submissions: Submissions;
  },
  position: 'first' | 'last',
) {
  const submissions = yield* fixture.submissions;
  const selected = position === 'first' ? Array.head(submissions) : Array.last(submissions);

  return yield* Effect.orDie(Effect.fromOption(selected));
});
