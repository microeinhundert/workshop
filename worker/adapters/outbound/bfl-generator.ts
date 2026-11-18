import { Effect, Option } from 'effect';
import {
  HttpClientRequest,
  HttpClientResponse,
  HttpIncomingMessage,
} from 'effect/http';
import {
  requirePollingUrl,
  requireNoBflRedirect,
  requireAcceptedBflKey,
  requireSuccessfulPoll,
  requireResultUrl,
  requireResultResponse,
  requireResultSize,
} from './bfl-guards.ts';
import { requireResolution } from '../../domain/generation-settings.ts';
import {
  ProviderSubmissionSchema,
  ProviderObservationSchema,
} from '../../domain/schemas.ts';
import { BflError } from '../../application/errors.ts';
import { domain } from '../../application/effects.ts';
import type { ImageGenerator, GenerationImages } from '../../application/ports.ts';
import { encodeBase64 } from '../../shared/encoding.ts';
import { readBounded } from './byte-stream.ts';
import { execute, type Fetcher } from './http-client.ts';
export class BflImageGenerator implements ImageGenerator {
  readonly fetcher: Fetcher;
  constructor(fetcher: Fetcher = (url, options) => fetch(url, options)) {
    this.fetcher = fetcher;
  }
  request(request: HttpClientRequest.HttpClientRequest) {
    return execute(request, this.fetcher).pipe(
      Effect.mapError(
        (cause) =>
          new BflError('BFL request failed; resume the same request', { cause }),
      ),
      Effect.tap((response) => domain(() => requireNoBflRedirect(response))),
    );
  }
  verify(key: string) {
    return Effect.scoped(
      this.request(
        HttpClientRequest.get('https://api.bfl.ai/v1/credits', {
          headers: { 'x-key': key },
        }),
      ).pipe(
        Effect.flatMap((response) => domain(() => requireAcceptedBflKey(response))),
      ),
    ).pipe(
      Effect.timeoutOrElse({
        duration: '10 seconds',
        orElse: () =>
          Effect.fail(new BflError('BFL connection verification timed out')),
      }),
    );
  }
  submit(
    {
      prompt,
      images,
      resolution = '2k',
    }: { prompt: string; images: GenerationImages; resolution?: string },
    key: string,
  ) {
    const self = this;
    return Effect.scoped(
      Effect.gen(function* () {
        yield* domain(() => requireResolution(resolution));
        const encoded = yield* Effect.forEach(
          Object.values(images),
          (image) => image.asset.readBytes().pipe(Effect.map(encodeBase64)),
          { concurrency: 1 },
        );
        const request = yield* HttpClientRequest.post(
          'https://api.bfl.ai/v1/flux-3-image',
          {
            headers: { 'x-key': key, 'content-type': 'application/json' },
          },
        ).pipe(
          HttpClientRequest.bodyJson({
            prompt,
            images: encoded,
            resolution,
            aspect_ratio: 'auto',
            grounding: false,
          }),
          Effect.mapError(
            (cause) => new BflError('Could not encode BFL submission', { cause }),
          ),
        );
        const response = yield* self.request(request);
        if (response.status < 200 || response.status >= 300)
          return {
            status: 'Rejected',
            message: `BFL returned HTTP ${response.status}. Check the connection, credits or request.`,
          };
        const value = yield* HttpIncomingMessage.schemaBodyJson(
          ProviderSubmissionSchema,
        )(response).pipe(
          Effect.mapError(
            (cause) => new BflError('Invalid BFL submission response', { cause }),
          ),
        );
        return {
          bfl_id: value.id,
          polling_url: yield* domain(() => requirePollingUrl(value.polling_url)),
          status: 'Pending',
          cost: value.cost ?? null,
        };
      }),
    ).pipe(
      Effect.timeoutOrElse({
        duration: '30 seconds',
        orElse: () =>
          Effect.fail(
            new BflError(
              'BFL submission timed out; outcome is uncertain. Resume the same request.',
            ),
          ),
      }),
    );
  }
  poll(url: string, key: string, timeout = 15000) {
    const self = this;
    return Effect.scoped(
      Effect.gen(function* () {
        const validated = yield* domain(() => requirePollingUrl(url));
        const response = yield* self.request(
          HttpClientRequest.get(validated, { headers: { 'x-key': key } }),
        );
        yield* domain(() => requireSuccessfulPoll(response));
        return yield* HttpIncomingMessage.schemaBodyJson(ProviderObservationSchema)(
          response,
        ).pipe(
          Effect.mapError(
            (cause) => new BflError('Invalid BFL status response', { cause }),
          ),
        );
      }),
    ).pipe(
      Effect.timeoutOrElse({
        duration: timeout,
        orElse: () =>
          Effect.fail(new BflError('Polling failed; resume the same job later')),
      }),
    );
  }
  recoverUrl(url: string, key: string) {
    const self = this;
    return Effect.gen(function* () {
      const value = yield* self.poll(url, key, 10000);
      const sample = value.result?.sample;
      if (value.status !== 'Ready' || !sample) return null;
      const result = yield* Effect.fromResult(requireResultUrl(sample));
      return result.href;
    });
  }
  download(value: string | undefined) {
    const self = this;
    return Effect.scoped(
      Effect.gen(function* () {
        const url = yield* domain(() => requireResultUrl(value));
        const response = yield* self.request(HttpClientRequest.get(url.href));
        const mime = yield* domain(() =>
          requireResultResponse(
            response,
            response.headers['content-type']?.split(';')[0],
          ),
        );
        const native = HttpClientResponse.toWeb(response);
        if (Option.isSome(native) && !native.value.body)
          return yield* Effect.fail(
            new BflError('Result download failed; resume this job'),
          );
        const length = response.headers['content-length'];
        if (length !== undefined)
          yield* domain(() => requireResultSize(Number(length)));
        const data = yield* readBounded(
          response.stream,
          requireResultSize,
          (cause) => new BflError('Result download failed; resume this job', { cause }),
        );
        return { mime, data };
      }),
    ).pipe(
      Effect.timeoutOrElse({
        duration: '20 seconds',
        orElse: () =>
          Effect.fail(new BflError('Result download timed out; resume this job')),
      }),
    );
  }
}
