import { Effect, Function, Schema, Struct } from 'effect';
import { HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { downloadFailed, requireResultMime, RESULT_LIMIT } from '#src/features/generations/api/bfl-result-download-limit.ts';
import { requirePollingUrl } from '#src/features/generations/api/bfl-url-guard.ts';
import { AcceptedSubmissionSchema, ProviderFailureDetailsSchema, ProviderObservationSchema, ProviderResultSchema, RejectedSubmissionSchema } from '#src/features/generations/model/provider-outcome.ts';
import { checkDownload, readDownload } from '#src/shared/api/bounded-download.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { BflError, BflKeyRejected, BflRequestFailed, BflResponseInvalid } from '#src/shared/model/bfl-failures.ts';

/**
 * BFL's answer to an accepted submission, decoded straight into the accepted submission: BFL's job `id` is the
 * `bflId` and its `polling_url` the `pollingUrl`, which stays text until the polling URL guard accepts it, a cost BFL
 * leaves out or reports as `null` is none, and the `Pending` status BFL does not send is filled in.
 */
export const BflAcceptedSubmissionSchema = AcceptedSubmissionSchema.mapFields(
  Struct.assign({
    cost: Schema.OptionFromOptionalNullOr(Schema.Unknown),
    pollingUrl: Schema.String,
    status: Schema.tagDefaultOmit('Pending'),
  }),
).pipe(
  Schema.encodeKeys({
    bflId: 'id',
    pollingUrl: 'polling_url',
  }),
);

/**
 * BFL's `get_result` answer, decoded straight into the observation: the `details`, `progress` and `result` keys BFL
 * leaves out or reports as `null` while a job runs are none, and keys Studio does not read (`preview`, `id`) are
 * ignored.
 */
export const BflObservationSchema = ProviderObservationSchema.mapFields(
  Struct.assign({
    details: Schema.OptionFromOptionalNullOr(ProviderFailureDetailsSchema),
    progress: Schema.OptionFromOptionalNullOr(Schema.Unknown),
    result: Schema.OptionFromOptionalNullOr(ProviderResultSchema),
  }),
);

/**
 * Decodes the JSON body of an accepted submission.
 */
const acceptedBody = HttpIncomingMessage.schemaBodyJson(BflAcceptedSubmissionSchema);

/**
 * Reads the response of an accepted submission into a pending provider submission whose polling URL is safe to
 * send the key to.
 */
const acceptedSubmission = Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
  const accepted = yield* acceptedBody(response).pipe(
    Effect.mapError((cause) => {
      return BflError.make({
        cause,
        message: 'Invalid BFL submission response',
        reason: BflResponseInvalid.make(),
      });
    }),
  );

  const pollingUrl = yield* domain(() => {
    return requirePollingUrl(accepted.pollingUrl);
  });

  return {
    ...accepted,
    pollingUrl,
  };
});

/**
 * A refused submission: BFL accepted no paid work, so it is a `Rejected` status rather than a failure.
 */
const rejectedSubmission = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.succeed(
    RejectedSubmissionSchema.make({
      message: `BFL returned HTTP ${response.status}. Check the connection, credits or request.`,
      status: 'Rejected',
    }),
  );
};

/**
 * Decodes the JSON body of a job status.
 */
const observationBody = HttpIncomingMessage.schemaBodyJson(BflObservationSchema);

/**
 * Decodes the job status BFL reported.
 */
const observation = (response: HttpClientResponse.HttpClientResponse) => {
  return observationBody(response).pipe(
    Effect.mapError((cause) => {
      return BflError.make({
        cause,
        message: 'Invalid BFL status response',
        reason: BflResponseInvalid.make(),
      });
    }),
  );
};

/**
 * The failure for a status poll BFL refused.
 */
const pollFailed = () => {
  return Effect.fail(
    BflError.make({
      message: 'Polling failed; resume the same job later',
      reason: BflRequestFailed.make(),
    }),
  );
};

/**
 * A key BFL accepted.
 */
const acceptedKey = Function.constant(Effect.void);

/**
 * The failure for a key BFL did not accept.
 */
const keyRejected = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.fail(
    BflError.make({
      message: `BFL did not accept the key (HTTP ${response.status}).`,
      reason: BflKeyRejected.make(),
    }),
  );
};

/**
 * The failure for a result download the delivery host refused.
 */
const refusedDownload = () => {
  return Effect.fail(downloadFailed());
};

/**
 * Reads a delivered result within the type and size limits: the declared headers first, then the bounded body.
 */
const resultImage = Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
  const { contentType } = yield* checkDownload(response, RESULT_LIMIT);

  const mime = yield* domain(() => {
    return requireResultMime(contentType);
  });

  const data = yield* readDownload(response, RESULT_LIMIT);

  return {
    data,
    mime,
  };
});

/**
 * The outcome of a submission: accepted with its polling URL, or rejected by an HTTP refusal.
 */
export const submissionOutcome = HttpClientResponse.matchStatus({
  '2xx': acceptedSubmission,
  orElse: rejectedSubmission,
});

/**
 * The job status a poll reported, failing when BFL refused the poll.
 */
export const pollOutcome = HttpClientResponse.matchStatus({
  '2xx': observation,
  orElse: pollFailed,
});

/**
 * Succeeds when BFL accepted the key, failing with the refusal otherwise.
 */
export const verificationOutcome = HttpClientResponse.matchStatus({
  '2xx': acceptedKey,
  orElse: keyRejected,
});

/**
 * The delivered result image, failing when the delivery host refused the download.
 */
export const downloadOutcome = HttpClientResponse.matchStatus({
  '2xx': resultImage,
  orElse: refusedDownload,
});
