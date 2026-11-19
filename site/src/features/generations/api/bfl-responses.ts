import { Effect, Function, Schema } from 'effect';
import { HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { downloadFailed, requireResultMime, RESULT_LIMIT } from '@/features/generations/api/bfl-result-limit';
import { requirePollingUrl } from '@/features/generations/api/bfl-url-guard';
import { ProviderObservationSchema } from '@/features/generations/model/provider-outcome';
import { checkDownload, readDownload } from '@/shared/api/bounded-download';
import { domain } from '@/shared/lib/domain-effect';
import { BflError, BflKeyRejected, BflRequestFailed, BflResponseInvalid } from '@/shared/model/bfl-errors';

/**
 * BFL's answer to an accepted submission; a response without a cost reports it as `null`.
 */
const BflSubmissionResponseSchema = Schema.Struct({
  cost: Schema.NullOr(Schema.Unknown).pipe(Schema.withDecodingDefault(Effect.succeed(null))),
  id: Schema.String,
  polling_url: Schema.String,
});

/**
 * Reads the response of an accepted submission into a pending provider submission.
 */
const acceptedSubmission = Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
  const accepted = yield* HttpIncomingMessage.schemaBodyJson(BflSubmissionResponseSchema)(response).pipe(
    Effect.mapError((cause) => {
      return BflError.make({ cause, message: 'Invalid BFL submission response', reason: BflResponseInvalid.make() });
    }),
  );

  const pollingUrl = yield* domain(() => {
    return requirePollingUrl(accepted.polling_url);
  });

  return { bfl_id: accepted.id, cost: accepted.cost, polling_url: pollingUrl, status: 'Pending' as const };
});

/**
 * A refused submission: BFL accepted no paid work, so it is a `Rejected` status rather than a failure.
 */
const rejectedSubmission = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.succeed({
    message: `BFL returned HTTP ${response.status}. Check the connection, credits or request.`,
    status: 'Rejected' as const,
  });
};

/**
 * Decodes the job status BFL reported.
 */
const observation = (response: HttpClientResponse.HttpClientResponse) => {
  return HttpIncomingMessage.schemaBodyJson(ProviderObservationSchema)(response).pipe(
    Effect.mapError((cause) => {
      return BflError.make({ cause, message: 'Invalid BFL status response', reason: BflResponseInvalid.make() });
    }),
  );
};

/**
 * The failure for a status poll BFL refused.
 */
const pollFailed = () => {
  return Effect.fail(BflError.make({ message: 'Polling failed; resume the same job later', reason: BflRequestFailed.make() }));
};

/**
 * A key BFL accepted.
 */
const acceptedKey = Function.constant(Effect.void);

/**
 * The failure for a key BFL did not accept.
 */
const keyRejected = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.fail(BflError.make({ message: `BFL did not accept the key (HTTP ${response.status}).`, reason: BflKeyRejected.make() }));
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
  const contentType = yield* checkDownload(response, RESULT_LIMIT);

  const mime = yield* domain(() => {
    return requireResultMime(contentType);
  });

  const data = yield* readDownload(response, RESULT_LIMIT);

  return { data, mime };
});

/**
 * The outcome of a submission: accepted with its polling URL, or rejected by an HTTP refusal.
 */
export const submissionOutcome = HttpClientResponse.matchStatus({ '2xx': acceptedSubmission, orElse: rejectedSubmission });

/**
 * The job status a poll reported, failing when BFL refused the poll.
 */
export const pollOutcome = HttpClientResponse.matchStatus({ '2xx': observation, orElse: pollFailed });

/**
 * Succeeds when BFL accepted the key, failing with the refusal otherwise.
 */
export const verificationOutcome = HttpClientResponse.matchStatus({ '2xx': acceptedKey, orElse: keyRejected });

/**
 * The delivered result image, failing when the delivery host refused the download.
 */
export const downloadOutcome = HttpClientResponse.matchStatus({ '2xx': resultImage, orElse: refusedDownload });
