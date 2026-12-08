import { type Duration, Effect, Function, Schema, Struct } from 'effect';
import { HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { refusalMessage } from '#src/features/generations/api/bfl-refusals.ts';
import { downloadFailed, requireResultMime, RESULT_LIMIT } from '#src/features/generations/api/bfl-result-download-limit.ts';
import { requirePollingUrl } from '#src/features/generations/api/bfl-url-guard.ts';
import { AcceptedSubmissionSchema, ProviderFailureDetailsSchema, ProviderObservationSchema, ProviderResultSchema, RejectedSubmissionSchema } from '#src/features/generations/model/provider-outcome.ts';
import { isDeliveryExpired } from '#src/features/generations/model/result-delivery.ts';
import { checkDownload, readDownload } from '#src/shared/api/bounded-download.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { BflError, BflKeyRejected, BflRequestFailed, BflResponseInvalid, BflResultExpired } from '#src/shared/model/bfl-failures.ts';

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
 * A refused submission: BFL accepted no paid work, so it is a `Rejected` status rather than a failure, with the cause
 * BFL's status names.
 */
const rejectedSubmission = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.succeed(
    RejectedSubmissionSchema.make({
      message: refusalMessage(response.status),
      status: 'Rejected',
    }),
  );
};

/**
 * The failure for a submission BFL answered with a status that does not say whether paid work began (a timeout, a
 * gateway or server error, or a status BFL does not document): the outcome is uncertain, as it is after a deadline, so
 * the same request is resumed rather than submitted again.
 */
const uncertainSubmission = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.fail(
    BflError.make({
      message: `BFL answered HTTP ${response.status}; the submission outcome is uncertain. Resume the same request.`,
      reason: BflRequestFailed.make(),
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
 * The failure for a request BFL refused because of the key itself.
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
 * The failure for a status poll BFL refused for another reason than the key, which can be resumed.
 */
const pollFailed = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.fail(
    BflError.make({
      message: `Polling failed (HTTP ${response.status}); resume the same job later`,
      reason: BflRequestFailed.make(),
    }),
  );
};

/**
 * A key BFL accepted.
 */
const acceptedKey = Function.constant(Effect.void);

/**
 * The failure for a key verification BFL refused for another reason than the key (credits, rate limit, outage), which
 * says what BFL answered without calling the key rejected.
 */
const verificationFailed = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.fail(
    BflError.make({
      message: refusalMessage(response.status),
      reason: BflRequestFailed.make(),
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
 * The failure for a delivery URL whose signature expired or whose file is gone: every later download fails the same
 * way, so the image is lost.
 */
const expiredDownload = () => {
  return Effect.fail(
    BflError.make({
      message: 'The result expired before it could be saved',
      reason: BflResultExpired.make(),
    }),
  );
};

/**
 * The failure for a delivery host's 403, 404 or 410 answer, by the age of the generation: after the delivery window the
 * result expired, inside it the answer may be transient and the download stays resumable.
 */
const missingDownload = (age: Duration.Duration) => {
  if (isDeliveryExpired(age)) {
    return expiredDownload();
  }

  return refusedDownload();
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
 * The outcome of a submission: accepted with its polling URL, rejected by one of the statuses BFL documents as a refusal
 * of the request itself (400, 401, 402, 403, 422, 429), or uncertain for any other status.
 */
export const submissionOutcome = HttpClientResponse.matchStatus({
  '2xx': acceptedSubmission,
  400: rejectedSubmission,
  401: rejectedSubmission,
  402: rejectedSubmission,
  403: rejectedSubmission,
  422: rejectedSubmission,
  429: rejectedSubmission,
  orElse: uncertainSubmission,
});

/**
 * The job status a poll reported, failing when BFL refused the poll: as a rejected key for 401 and 403.
 */
export const pollOutcome = HttpClientResponse.matchStatus({
  '2xx': observation,
  401: keyRejected,
  403: keyRejected,
  orElse: pollFailed,
});

/**
 * Succeeds when BFL accepted the key, failing with the refusal otherwise: as a rejected key for 401 and 403.
 */
export const verificationOutcome = HttpClientResponse.matchStatus({
  '2xx': acceptedKey,
  401: keyRejected,
  403: keyRejected,
  orElse: verificationFailed,
});

/**
 * The delivered result image of a generation of the given age, failing as expired when the delivery host answers 403,
 * 404 or 410 after the delivery window and as a refused, resumable download for any other refusal.
 */
export const downloadOutcome = (age: Duration.Duration) => {
  return HttpClientResponse.matchStatus({
    '2xx': resultImage,
    403: () => {
      return missingDownload(age);
    },
    404: () => {
      return missingDownload(age);
    },
    410: () => {
      return missingDownload(age);
    },
    orElse: refusedDownload,
  });
};
