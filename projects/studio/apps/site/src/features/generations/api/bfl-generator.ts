import { Duration, Effect, Layer, type Redacted, type Scope } from 'effect';
import { HttpClient, type HttpClientRequest } from 'effect/http';

import { KeyVerification, type KeyVerifier } from '#src/features/connections/model/key-verification.ts';
import { bflClients } from '#src/features/generations/api/bfl-client.ts';
import { type Deadline, withDeadline } from '#src/features/generations/api/bfl-deadline.ts';
import { keyHeader } from '#src/features/generations/api/bfl-key-header.ts';
import { submissionRequest } from '#src/features/generations/api/bfl-requests.ts';
import { downloadOutcome, pollOutcome, submissionOutcome, verificationOutcome } from '#src/features/generations/api/bfl-responses.ts';
import { requirePollingUrl, requireResultUrl } from '#src/features/generations/api/bfl-url-guard.ts';
import { Generator, type ImageGenerator, type SubmissionInput } from '#src/features/generations/model/image-generator.ts';
import type { BflPollingUrl } from '#src/features/generations/model/provider-outcome.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { BflError, BflNotSent } from '#src/shared/model/bfl-failures.ts';

/**
 * BFL endpoint used to verify a key without spending credits.
 */
const CREDITS_URL = 'https://api.bfl.ai/v1/credits';

/**
 * Provider timeout for a status poll when the caller gives none.
 */
const DEFAULT_POLL_TIMEOUT = Duration.seconds(15);

/**
 * Time limit for downloading a result image.
 */
const DOWNLOAD_DEADLINE: Deadline = {
  duration: Duration.seconds(20),
  message: 'Result download timed out; resume this job',
};

/**
 * Time limit for a submission; after it the outcome is uncertain, so the job must be resumed rather than
 * resubmitted.
 */
const SUBMISSION_DEADLINE: Deadline = {
  duration: Duration.seconds(30),
  message: 'BFL submission timed out; outcome is uncertain. Resume the same request.',
};

/**
 * Time limit for building a submission request (reading its reference images); the record is claimed meanwhile, and
 * nothing has been sent when it runs out.
 */
const REQUEST_BUILD_TIMEOUT = Duration.seconds(10);

/**
 * Time limit for verifying a BFL key.
 */
const VERIFICATION_DEADLINE: Deadline = {
  duration: Duration.seconds(10),
  message: 'BFL connection verification timed out',
};

/**
 * Talks to the BFL API: submits generations, polls their progress, downloads results and verifies keys.
 * Every call is time-boxed and refuses redirects so the key never leaks.
 */
export class BflImageGenerator implements ImageGenerator, KeyVerifier {
  /**
   * The key check on the application's HTTP client.
   */
  static readonly keyVerificationLayerNoDeps = Layer.effect(
    KeyVerification,
    HttpClient.HttpClient.useSync((httpClient) => {
      return new BflImageGenerator(httpClient);
    }),
  );

  /**
   * The generator on the application's HTTP client.
   */
  static readonly layerNoDeps = Layer.effect(
    Generator,
    HttpClient.HttpClient.useSync((httpClient) => {
      return new BflImageGenerator(httpClient);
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
   * Downloads a result image from a validated delivery URL, enforcing the type and size limits. A refusal of the
   * delivery host reads as an expired result only once the generation, of the given age, outlived the delivery window.
   */
  readonly download = Effect.fn('BflImageGenerator.download')(
    {
      self: this,
    },
    function* (value: string | undefined, age: Duration.Duration) {
      const url = yield* domain(() => {
        return requireResultUrl(value);
      });

      const response = yield* this.retryingClient.get(url);

      return yield* downloadOutcome(age)(response);
    },
    withDeadline(DOWNLOAD_DEADLINE),
  );

  /**
   * Sends a built submission request within the submission deadline, which is the only part of a submission whose
   * outcome the deadline leaves uncertain.
   */
  readonly #send = Effect.fnUntraced(
    {
      self: this,
    },
    function* (request: HttpClientRequest.HttpClientRequest) {
      const response = yield* this.client.execute(request);

      return yield* submissionOutcome(response);
    },
    withDeadline(SUBMISSION_DEADLINE),
  );

  /**
   * Submits a generation; one of BFL's documented refusals becomes a `Rejected` status, and any other failing status,
   * like a timeout, an uncertain outcome.
   */
  readonly submit = Effect.fn('BflImageGenerator.submit')(
    {
      self: this,
    },
    function* (input: SubmissionInput, key: Redacted.Redacted) {
      const request = yield* submissionRequest(input, key).pipe(
        Effect.timeoutOrElse({
          duration: REQUEST_BUILD_TIMEOUT,
          orElse: () => {
            return Effect.fail(
              BflError.make({
                message: 'Building the BFL submission timed out; nothing was sent',
                reason: BflNotSent.make(),
              }),
            );
          },
        }),
      );

      return yield* this.#send(request);
    },
  );

  /**
   * Confirms BFL accepts the key by reading the account's credits.
   */
  readonly verify = Effect.fn('BflImageGenerator.verify')(
    {
      self: this,
    },
    function* (key: Redacted.Redacted) {
      const response = yield* this.retryingClient.get(CREDITS_URL, {
        headers: keyHeader(key),
      });

      return yield* verificationOutcome(response);
    },
    withDeadline(VERIFICATION_DEADLINE),
  );

  /**
   * Fetches the current status of a submitted job from its polling URL, which the polling URL guard checks again
   * before the key is sent: a stored generation's URL is decoded without it.
   */
  readonly #pollStatus = Effect.fnUntraced(
    {
      self: this,
    },
    function* (url: BflPollingUrl, key: Redacted.Redacted) {
      const pollingUrl = yield* domain(() => {
        return requirePollingUrl(url);
      });

      const response = yield* this.client.get(pollingUrl, {
        headers: keyHeader(key),
      });

      return yield* pollOutcome(response);
    },
  );

  /**
   * Creates the generator on the given HTTP client, which tests back with a stub.
   */
  constructor(client: HttpClient.HttpClient) {
    const clients = bflClients(client);
    this.client = clients.client;
    this.retryingClient = clients.retryingClient;
  }

  /**
   * Fetches the current status of a submitted job within the caller's timeout.
   */
  poll(url: BflPollingUrl, key: Redacted.Redacted, timeout: Duration.Duration = DEFAULT_POLL_TIMEOUT) {
    return withDeadline({
      duration: timeout,
      message: 'Polling failed; resume the same job later',
    })(this.#pollStatus(url, key));
  }
}
