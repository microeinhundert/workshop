import { Effect, Option, Record } from 'effect';
import { HttpClientRequest, HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { requireResolution } from '@/features/drafts/model/resolution';
import {
  isSuccessfulStatus,
  requireAcceptedBflKey,
  requireNoBflRedirect,
  requirePollingUrl,
  requireResultResponse,
  requireResultSize,
  requireResultUrl,
  requireSuccessfulPoll,
} from '@/features/generations/api/bfl-guards';
import { isPresentText } from '@/features/generations/model/text';
import { readBounded } from '@/shared/api/byte-stream';
import { execute, type Fetcher } from '@/shared/api/http-client';
import { domain } from '@/shared/lib/effects';
import { encodeBase64 } from '@/shared/lib/encoding';
import { BflError } from '@/shared/model/errors';
import type { GenerationImages, ImageGenerator } from '@/shared/model/ports';
import { ProviderObservationSchema, ProviderSubmissionSchema } from '@/shared/model/schemas';

const CREDITS_URL = 'https://api.bfl.ai/v1/credits';

const SUBMIT_URL = 'https://api.bfl.ai/v1/flux-3-image';

const RECOVERY_POLL_TIMEOUT_MS = 10_000;

const DEFAULT_POLL_TIMEOUT_MS = 15_000;

const DOWNLOAD_FAILED = 'Result download failed; resume this job';

type GenerationImage = GenerationImages[string];

interface SubmissionInput {
  images: GenerationImages;
  prompt: string;
  resolution?: string;
}

const fetchWithGlobal: Fetcher = async (url, options) => {
  const response = await fetch(url, options);
  return response;
};

const encodeImage = Effect.fn('BflImageGenerator.encodeImage')(function* (image: GenerationImage) {
  const bytes = yield* image.asset.readBytes();
  return encodeBase64(bytes);
});

const contentMime = (contentType: string | undefined) => {
  return contentType?.split(';')[0];
};

export class BflImageGenerator implements ImageGenerator {
  readonly fetcher: Fetcher;

  constructor(fetcher: Fetcher = fetchWithGlobal) {
    this.fetcher = fetcher;
  }

  download(value: string | undefined) {
    const image = Effect.gen({ self: this }, function* () {
      const url = yield* domain(() => {
        return requireResultUrl(value);
      });
      const response = yield* this.request(HttpClientRequest.get(url.href));
      const mime = yield* domain(() => {
        return requireResultResponse(response, contentMime(response.headers['content-type']));
      });
      const native = HttpClientResponse.toWeb(response);
      if (Option.isSome(native) && native.value.body === null) {
        return yield* Effect.fail(new BflError(DOWNLOAD_FAILED));
      }
      const length = response.headers['content-length'];
      if (length !== undefined) {
        yield* domain(() => {
          return requireResultSize(Number(length));
        });
      }
      const data = yield* readBounded(response.stream, requireResultSize, (cause) => {
        return new BflError(DOWNLOAD_FAILED, { cause });
      });
      return { data, mime };
    });
    return Effect.scoped(image).pipe(
      Effect.timeoutOrElse({
        duration: '20 seconds',
        orElse: () => {
          return Effect.fail(new BflError('Result download timed out; resume this job'));
        },
      }),
    );
  }

  poll(url: string, key: string, timeout = DEFAULT_POLL_TIMEOUT_MS) {
    const observation = Effect.gen({ self: this }, function* () {
      const pollingUrl = yield* domain(() => {
        return requirePollingUrl(url);
      });
      const response = yield* this.request(HttpClientRequest.get(pollingUrl, { headers: { 'x-key': key } }));
      yield* domain(() => {
        return requireSuccessfulPoll(response);
      });
      return yield* HttpIncomingMessage.schemaBodyJson(ProviderObservationSchema)(response).pipe(
        Effect.mapError((cause) => {
          return new BflError('Invalid BFL status response', { cause });
        }),
      );
    });
    return Effect.scoped(observation).pipe(
      Effect.timeoutOrElse({
        duration: timeout,
        orElse: () => {
          return Effect.fail(new BflError('Polling failed; resume the same job later'));
        },
      }),
    );
  }

  recoverUrl(url: string, key: string) {
    return Effect.gen({ self: this }, function* () {
      const observation = yield* this.poll(url, key, RECOVERY_POLL_TIMEOUT_MS);
      const sample = observation.result?.sample;
      if (observation.status !== 'Ready' || !isPresentText(sample)) {
        return null;
      }
      const resultUrl = yield* domain(() => {
        return requireResultUrl(sample);
      });
      return resultUrl.href;
    });
  }

  request(request: HttpClientRequest.HttpClientRequest) {
    return Effect.gen({ self: this }, function* () {
      const response = yield* execute(request, this.fetcher).pipe(
        Effect.mapError((cause) => {
          return new BflError('BFL request failed; resume the same request', { cause });
        }),
      );
      yield* domain(() => {
        return requireNoBflRedirect(response);
      });
      return response;
    });
  }

  submit({ images, prompt, resolution = '2k' }: SubmissionInput, key: string) {
    const submission = Effect.gen({ self: this }, function* () {
      yield* domain(() => {
        return requireResolution(resolution);
      });
      const encoded = yield* Effect.forEach(Record.values(images), encodeImage, { concurrency: 1 });
      const request = yield* HttpClientRequest.post(SUBMIT_URL, { headers: { 'content-type': 'application/json', 'x-key': key } }).pipe(
        HttpClientRequest.bodyJson({ aspect_ratio: 'auto', grounding: false, images: encoded, prompt, resolution }),
        Effect.mapError((cause) => {
          return new BflError('Could not encode BFL submission', { cause });
        }),
      );
      const response = yield* this.request(request);
      if (!isSuccessfulStatus(response.status)) {
        return {
          message: `BFL returned HTTP ${response.status}. Check the connection, credits or request.`,
          status: 'Rejected',
        };
      }
      const accepted = yield* HttpIncomingMessage.schemaBodyJson(ProviderSubmissionSchema)(response).pipe(
        Effect.mapError((cause) => {
          return new BflError('Invalid BFL submission response', { cause });
        }),
      );
      const pollingUrl = yield* domain(() => {
        return requirePollingUrl(accepted.polling_url);
      });
      return { bfl_id: accepted.id, cost: accepted.cost ?? null, polling_url: pollingUrl, status: 'Pending' };
    });
    return Effect.scoped(submission).pipe(
      Effect.timeoutOrElse({
        duration: '30 seconds',
        orElse: () => {
          return Effect.fail(new BflError('BFL submission timed out; outcome is uncertain. Resume the same request.'));
        },
      }),
    );
  }

  verify(key: string) {
    const verification = Effect.gen({ self: this }, function* () {
      const response = yield* this.request(HttpClientRequest.get(CREDITS_URL, { headers: { 'x-key': key } }));
      yield* domain(() => {
        return requireAcceptedBflKey(response);
      });
    });
    return Effect.scoped(verification).pipe(
      Effect.timeoutOrElse({
        duration: '10 seconds',
        orElse: () => {
          return Effect.fail(new BflError('BFL connection verification timed out'));
        },
      }),
    );
  }
}
