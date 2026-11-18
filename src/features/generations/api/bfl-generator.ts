import { type Duration, Effect, Option, Predicate, Record } from 'effect';
import { HttpClientRequest, HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { requireResolution } from '@/features/drafts/model/resolution';
import {
  isSuccessfulStatus,
  requireAcceptedBflKey,
  requireDeclaredResultSize,
  requireNoBflRedirect,
  requirePollingUrl,
  requireResultResponse,
  requireResultSize,
  requireResultUrl,
  requireSuccessfulPoll,
} from '@/features/generations/api/bfl-guards';
import { readBounded } from '@/shared/api/byte-stream';
import { execute, type Fetcher } from '@/shared/api/http-client';
import { domain } from '@/shared/lib/effects';
import { encodeBase64 } from '@/shared/lib/encoding';
import { presentText } from '@/shared/lib/text';
import { BflError, BflRequestFailed, BflResponseInvalid, BflTimedOut } from '@/shared/model/errors';
import type { GenerationImages, ImageGenerator } from '@/shared/model/ports';
import { ProviderObservationSchema, ProviderSubmissionSchema } from '@/shared/model/schemas';
import type { ProviderObservation } from '@/shared/model/types';

/**
 * BFL endpoint used to verify a key without spending credits.
 */
const CREDITS_URL = 'https://api.bfl.ai/v1/credits';

/**
 * BFL endpoint that accepts new image generations.
 */
const SUBMIT_URL = 'https://api.bfl.ai/v1/flux-3-image';

/**
 * Provider timeout when recovering a result URL for a previously finished job.
 */
const RECOVERY_POLL_TIMEOUT_MS = 10_000;

/**
 * Provider timeout for a status poll when the caller gives none.
 */
const DEFAULT_POLL_TIMEOUT_MS = 15_000;

/**
 * Shown when a result download breaks off; the job itself stays resumable.
 */
const DOWNLOAD_FAILED = 'Result download failed; resume this job';

/**
 * One reference image passed to a submission.
 */
type GenerationImage = GenerationImages[string];

/**
 * The prompt, reference images and resolution of one BFL submission.
 */
interface SubmissionInput {
  images: GenerationImages;
  prompt: string;
  resolution?: string;
}

/**
 * How long one BFL call may take, and the error message reported when it takes longer.
 */
interface Deadline {
  duration: Duration.Input;
  message: string;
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
 * Default fetcher that delegates to the runtime's global `fetch`.
 */
const fetchWithGlobal: Fetcher = async (url, options) => {
  const response = await fetch(url, options);

  return response;
};

/**
 * Reads a reference image and encodes it as base64 for the JSON submission body.
 */
const encodeImage = Effect.fn('BflImageGenerator.encodeImage')(function* (image: GenerationImage) {
  const bytes = yield* image.asset.readBytes();

  return encodeBase64(bytes);
});

/**
 * Whether the platform response carries no body at all, so there is nothing to download.
 */
const hasNoBody = (response: HttpClientResponse.HttpClientResponse) => {
  return Option.exists(HttpClientResponse.toWeb(response), (native) => {
    return Predicate.isNull(native.body);
  });
};

/**
 * The sample URL of a finished observation, absent while the job is not ready or has no sample.
 */
const readySample = (observation: ProviderObservation) => {
  if (observation.status !== 'Ready') {
    return Option.none<string>();
  }

  return presentText(observation.result?.sample);
};

/**
 * Runs a scoped BFL call and fails with a `BflError` when it exceeds its deadline, so a hanging provider
 * cannot hold a request open.
 */
const withDeadline = <Success, Failure, Requirements>(call: Effect.Effect<Success, Failure, Requirements>, { duration, message }: Deadline) => {
  return Effect.scoped(call).pipe(
    Effect.timeoutOrElse({
      duration,
      orElse: () => {
        return Effect.fail(new BflError({ message, reason: new BflTimedOut() }));
      },
    }),
  );
};

/**
 * Validates the resolution, encodes the reference images and builds the authenticated submission request.
 */
const submissionRequest = Effect.fnUntraced(function* ({ images, prompt, resolution }: Required<SubmissionInput>, key: string) {
  yield* domain(() => {
    return requireResolution(resolution);
  });
  const encoded = yield* Effect.forEach(Record.values(images), encodeImage, { concurrency: 1 });

  return yield* HttpClientRequest.post(SUBMIT_URL, { headers: { 'content-type': 'application/json', 'x-key': key } }).pipe(
    HttpClientRequest.bodyJson({ aspect_ratio: 'auto', grounding: false, images: encoded, prompt, resolution }),
    Effect.mapError((cause) => {
      return new BflError({ cause, message: 'Could not encode BFL submission', reason: new BflRequestFailed() });
    }),
  );
});

/**
 * Reads the response of an accepted submission into a pending provider submission.
 */
const acceptedSubmission = Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
  const accepted = yield* HttpIncomingMessage.schemaBodyJson(ProviderSubmissionSchema)(response).pipe(
    Effect.mapError((cause) => {
      return new BflError({ cause, message: 'Invalid BFL submission response', reason: new BflResponseInvalid() });
    }),
  );

  const pollingUrl = yield* domain(() => {
    return requirePollingUrl(accepted.polling_url);
  });

  return { bfl_id: accepted.id, cost: accepted.cost ?? null, polling_url: pollingUrl, status: 'Pending' };
});

/**
 * Talks to the BFL API: submits generations, polls their progress, downloads results and verifies keys.
 * Every call is time-boxed and refuses redirects so the key never leaks.
 */
export class BflImageGenerator implements ImageGenerator {
  readonly fetcher: Fetcher;

  /**
   * Creates the generator with an injectable fetcher, which tests replace.
   */
  constructor(fetcher: Fetcher = fetchWithGlobal) {
    this.fetcher = fetcher;
  }

  /**
   * Downloads a result image from a validated delivery URL, enforcing the type and size limits.
   */
  download(value: string | undefined) {
    return withDeadline(
      Effect.gen({ self: this }, function* () {
        const url = yield* domain(() => {
          return requireResultUrl(value);
        });

        const response = yield* this.request(HttpClientRequest.get(url.href));

        const mime = yield* domain(() => {
          return requireResultResponse(response, response.headers['content-type']);
        });

        if (hasNoBody(response)) {
          return yield* Effect.fail(new BflError({ message: DOWNLOAD_FAILED, reason: new BflRequestFailed() }));
        }

        yield* domain(() => {
          return requireDeclaredResultSize(response.headers['content-length']);
        });

        const data = yield* readBounded(response.stream, requireResultSize, (cause) => {
          return new BflError({ cause, message: DOWNLOAD_FAILED, reason: new BflRequestFailed() });
        });

        return { data, mime };
      }),
      DOWNLOAD_DEADLINE,
    );
  }

  /**
   * Fetches the current status of a submitted job from its validated polling URL.
   */
  poll(url: string, key: string, timeout = DEFAULT_POLL_TIMEOUT_MS) {
    return withDeadline(
      Effect.gen({ self: this }, function* () {
        const pollingUrl = yield* domain(() => {
          return requirePollingUrl(url);
        });

        const response = yield* this.request(HttpClientRequest.get(pollingUrl, { headers: { 'x-key': key } }));
        yield* domain(() => {
          return requireSuccessfulPoll(response);
        });

        return yield* HttpIncomingMessage.schemaBodyJson(ProviderObservationSchema)(response).pipe(
          Effect.mapError((cause) => {
            return new BflError({ cause, message: 'Invalid BFL status response', reason: new BflResponseInvalid() });
          }),
        );
      }),
      { duration: timeout, message: 'Polling failed; resume the same job later' },
    );
  }

  /**
   * Looks up the result URL of a finished job, or `null` when it is not ready.
   */
  recoverUrl(url: string, key: string) {
    return Effect.gen({ self: this }, function* () {
      const observation = yield* this.poll(url, key, RECOVERY_POLL_TIMEOUT_MS);
      const sample = readySample(observation);

      if (Option.isNone(sample)) {
        return null;
      }

      const resultUrl = yield* domain(() => {
        return requireResultUrl(sample.value);
      });

      return resultUrl.href;
    });
  }

  /**
   * Sends one request to BFL and rejects redirects before their response is used.
   */
  request(request: HttpClientRequest.HttpClientRequest) {
    return Effect.gen({ self: this }, function* () {
      const response = yield* execute(request, this.fetcher).pipe(
        Effect.mapError((cause) => {
          return new BflError({ cause, message: 'BFL request failed; resume the same request', reason: new BflRequestFailed() });
        }),
      );

      yield* domain(() => {
        return requireNoBflRedirect(response);
      });

      return response;
    });
  }

  /**
   * Submits a generation. HTTP rejections become a `Rejected` status rather than a failure, because BFL
   * accepted no paid work.
   */
  submit({ images, prompt, resolution = '2k' }: SubmissionInput, key: string) {
    return withDeadline(
      Effect.gen({ self: this }, function* () {
        const request = yield* submissionRequest({ images, prompt, resolution }, key);
        const response = yield* this.request(request);

        if (!isSuccessfulStatus(response.status)) {
          return {
            message: `BFL returned HTTP ${response.status}. Check the connection, credits or request.`,
            status: 'Rejected',
          };
        }

        return yield* acceptedSubmission(response);
      }),
      SUBMISSION_DEADLINE,
    );
  }

  /**
   * Confirms BFL accepts the key by reading the account's credits.
   */
  verify(key: string) {
    return withDeadline(
      Effect.gen({ self: this }, function* () {
        const response = yield* this.request(HttpClientRequest.get(CREDITS_URL, { headers: { 'x-key': key } }));
        yield* domain(() => {
          return requireAcceptedBflKey(response);
        });
      }),
      VERIFICATION_DEADLINE,
    );
  }
}
