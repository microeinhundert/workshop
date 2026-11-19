import { Duration, Effect, Function, Layer, Record, Redacted, Schedule, Schema, type Scope } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { KeyVerification, type KeyVerifier } from '@/features/connections/model/ports';
import { type Resolution, ResolutionSchema } from '@/features/drafts/model/composition-settings';
import { downloadFailed, requirePollingUrl, requireResultMime, requireResultUrl, RESULT_LIMIT, unexpectedRedirect } from '@/features/generations/api/bfl-guards';
import { ProviderObservationSchema } from '@/features/generations/model/generation-status';
import { type GenerationImages, Generator, type ImageGenerator } from '@/features/generations/model/ports';
import { checkDownload, readDownload } from '@/shared/api/bounded-download';
import { isRedirectStatus, outboundClient } from '@/shared/api/http-client';
import { domain } from '@/shared/lib/effects';
import { BflError, BflKeyRejected, BflRequestFailed, BflResponseInvalid, BflTimedOut } from '@/shared/model/errors';

/**
 * BFL endpoint used to verify a key without spending credits.
 */
const CREDITS_URL = 'https://api.bfl.ai/v1/credits';

/**
 * BFL endpoint that accepts new image generations.
 */
const SUBMIT_URL = 'https://api.bfl.ai/v1/flux-3-image';

/**
 * Provider timeout for a status poll when the caller gives none.
 */
const DEFAULT_POLL_TIMEOUT = Duration.seconds(15);

/**
 * Retries of an idempotent read (key verification, result download) after a transient failure or response
 * (408, 429, 5xx), backing off exponentially and honoring `Retry-After`; each call's deadline still bounds the
 * whole attempt. Paid submissions are never retried, and status polls are repeated by the polling schedule.
 */
const TRANSIENT_RETRY = { schedule: Schedule.exponential('100 millis'), times: 2 };

/**
 * The JSON body of a submission; reference images travel as base64 in insertion order.
 */
export const BflSubmissionBodySchema = Schema.Struct({
  aspect_ratio: Schema.Literal('auto'),
  grounding: Schema.Literal(false),
  images: Schema.Array(Schema.Uint8ArrayFromBase64),
  prompt: Schema.String,
  resolution: ResolutionSchema,
});

/**
 * BFL's answer to an accepted submission; a response without a cost reports it as `null`.
 */
const BflSubmissionResponseSchema = Schema.Struct({
  cost: Schema.NullOr(Schema.Unknown).pipe(Schema.withDecodingDefault(Effect.succeed(null))),
  id: Schema.String,
  polling_url: Schema.String,
});

/**
 * One reference image passed to a submission.
 */
type GenerationImage = GenerationImages[string];

/**
 * The prompt, reference images and resolution of one BFL submission.
 */
interface SubmissionInput {
  readonly images: GenerationImages;
  readonly prompt: string;
  readonly resolution: Resolution;
}

/**
 * How long one BFL call may take, and the error message reported when it takes longer.
 */
interface Deadline {
  readonly duration: Duration.Input;
  readonly message: string;
}

/**
 * Time limit for downloading a result image.
 */
const DOWNLOAD_DEADLINE: Deadline = { duration: '20 seconds', message: 'Result download timed out; resume this job' };

/**
 * Time limit for a submission; after it the outcome is uncertain, so the job must be resumed rather than
 * resubmitted.
 */
const SUBMISSION_DEADLINE: Deadline = { duration: '30 seconds', message: 'BFL submission timed out; outcome is uncertain. Resume the same request.' };

/**
 * Time limit for verifying a BFL key.
 */
const VERIFICATION_DEADLINE: Deadline = { duration: '10 seconds', message: 'BFL connection verification timed out' };

/**
 * The header that authenticates a BFL call; the only place the redacted key is unwrapped.
 */
const keyHeader = (key: Redacted.Redacted) => {
  return { 'x-key': Redacted.value(key) };
};

/**
 * The failure of a BFL call whose request could not be completed; the same request may be resumed.
 */
const requestFailed = (cause: unknown) => {
  return BflError.make({ cause, message: 'BFL request failed; resume the same request', reason: BflRequestFailed.make() });
};

/**
 * BFL's HTTP client: transport failures become `BflError`s, and redirects are refused before their response is
 * used, so the key header never leaves for another host.
 */
const bflClient = <Failure, Requirements>(client: HttpClient.HttpClient.With<Failure, Requirements>) => {
  return client.pipe(
    HttpClient.transformResponse(Effect.mapError(requestFailed)),
    HttpClient.filterOrFail((response) => {
      return !isRedirectStatus(response.status);
    }, unexpectedRedirect),
  );
};

/**
 * Reads the bytes of a reference image.
 */
const imageBytes = (image: GenerationImage) => {
  return image.asset.readBytes;
};

/**
 * Runs a scoped BFL call and fails with a `BflError` when it exceeds its deadline, so a hanging provider
 * cannot hold a request open. The deadline covers reading and decoding the body, which a client timeout would not.
 */
const withDeadline = ({ duration, message }: Deadline) => {
  return <Success, Failure, Requirements>(call: Effect.Effect<Success, Failure, Requirements>) => {
    return Effect.scoped(call).pipe(
      Effect.timeoutOrElse({
        duration,
        orElse: () => {
          return Effect.fail(BflError.make({ message, reason: BflTimedOut.make() }));
        },
      }),
    );
  };
};

/**
 * Encodes the reference images and builds the authenticated submission request.
 */
const submissionRequest = Effect.fnUntraced(function* ({ images, prompt, resolution }: SubmissionInput, key: Redacted.Redacted) {
  const references = yield* Effect.forEach(Record.values(images), imageBytes, { concurrency: 1 });

  return yield* HttpClientRequest.post(SUBMIT_URL, { headers: keyHeader(key) }).pipe(
    HttpClientRequest.schemaBodyJson(BflSubmissionBodySchema)({ aspect_ratio: 'auto', grounding: false, images: references, prompt, resolution }),
    Effect.mapError((cause) => {
      return BflError.make({ cause, message: 'Could not encode BFL submission', reason: BflRequestFailed.make() });
    }),
  );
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
 * Talks to the BFL API: submits generations, polls their progress, downloads results and verifies keys.
 * Every call is time-boxed and refuses redirects so the key never leaks.
 */
export class BflImageGenerator implements ImageGenerator, KeyVerifier {
  /**
   * The key check on the application's HTTP client.
   */
  static readonly keyVerificationLayer = Layer.effect(
    KeyVerification,
    HttpClient.HttpClient.useSync((client) => {
      return new BflImageGenerator(client);
    }),
  );

  /**
   * The generator on the application's HTTP client.
   */
  static readonly layer = Layer.effect(
    Generator,
    HttpClient.HttpClient.useSync((client) => {
      return new BflImageGenerator(client);
    }),
  );

  /**
   * Client for calls sent exactly once: paid submissions and status polls.
   */
  readonly client: HttpClient.HttpClient.With<BflError, Scope.Scope>;

  /**
   * Client for idempotent reads, which retries transient failures.
   */
  readonly retryingClient: HttpClient.HttpClient.With<BflError, Scope.Scope>;

  /**
   * Downloads a result image from a validated delivery URL, enforcing the type and size limits.
   */
  readonly download = Effect.fn('BflImageGenerator.download')(
    { self: this },
    function* (value: string | undefined) {
      const url = yield* domain(() => {
        return requireResultUrl(value);
      });

      const response = yield* this.retryingClient.get(url);

      return yield* HttpClientResponse.matchStatus(response, { '2xx': resultImage, orElse: refusedDownload });
    },
    withDeadline(DOWNLOAD_DEADLINE),
  );

  /**
   * Submits a generation; an HTTP refusal becomes a `Rejected` status.
   */
  readonly submit = Effect.fn('BflImageGenerator.submit')(
    { self: this },
    function* (input: SubmissionInput, key: Redacted.Redacted) {
      const request = yield* submissionRequest(input, key);
      const response = yield* this.client.execute(request);

      return yield* HttpClientResponse.matchStatus(response, { '2xx': acceptedSubmission, orElse: rejectedSubmission });
    },
    withDeadline(SUBMISSION_DEADLINE),
  );

  /**
   * Confirms BFL accepts the key by reading the account's credits.
   */
  readonly verify = Effect.fn('BflImageGenerator.verify')(
    { self: this },
    function* (key: Redacted.Redacted) {
      const response = yield* this.retryingClient.get(CREDITS_URL, { headers: keyHeader(key) });

      return yield* HttpClientResponse.matchStatus(response, { '2xx': acceptedKey, orElse: keyRejected });
    },
    withDeadline(VERIFICATION_DEADLINE),
  );

  /**
   * Fetches the current status of a submitted job from its validated polling URL.
   */
  readonly #pollStatus = Effect.fnUntraced({ self: this }, function* (url: string, key: Redacted.Redacted) {
    const pollingUrl = yield* domain(() => {
      return requirePollingUrl(url);
    });

    const response = yield* this.client.get(pollingUrl, { headers: keyHeader(key) });

    return yield* HttpClientResponse.matchStatus(response, { '2xx': observation, orElse: pollFailed });
  });

  /**
   * Creates the generator on the given HTTP client, which tests back with a stub.
   */
  constructor(client: HttpClient.HttpClient) {
    const outbound = outboundClient(client);
    this.client = bflClient(outbound);
    this.retryingClient = bflClient(HttpClient.retryTransient(outbound, TRANSIENT_RETRY));
  }

  /**
   * Fetches the current status of a submitted job within the caller's timeout.
   */
  poll(url: string, key: Redacted.Redacted, timeout: Duration.Duration = DEFAULT_POLL_TIMEOUT) {
    return withDeadline({ duration: timeout, message: 'Polling failed; resume the same job later' })(this.#pollStatus(url, key));
  }
}
