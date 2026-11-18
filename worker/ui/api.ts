import { Data, Effect, Schema } from 'effect';
import { FetchHttpClient, HttpClient, HttpClientRequest } from 'effect/http';
import {
  GalleryPageSchema,
  GroupStateSchema,
  ConnectionStateSchema,
  type GalleryPage,
  type GroupState,
  type ConnectionState,
} from '../shared/view-models.ts';
export class StudioRequestError extends Data.TaggedError('StudioRequestError')<{
  readonly message: string;
  readonly cause?: unknown;
}> {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super({ message, ...options });
  }
}
export function postJSON(
  path: string,
  body: unknown,
  fallback = 'The request failed. Please try again.',
) {
  return Effect.scoped(
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;
      const url = new URL(
        path,
        globalThis.location?.origin || 'https://studio.invalid',
      );
      const request = yield* HttpClientRequest.post(url).pipe(
        HttpClientRequest.bodyJson(body),
        Effect.mapError(
          (cause) =>
            new StudioRequestError('The request could not be encoded.', { cause }),
        ),
      );
      const response = yield* HttpClient.withScope(client)
        .execute(request)
        .pipe(
          Effect.mapError(
            (cause) =>
              new StudioRequestError(
                'Could not reach Studio. Check your connection and try again.',
                { cause },
              ),
          ),
        );
      const data = yield* response.json.pipe(
        Effect.mapError(
          (cause) =>
            new StudioRequestError(
              'Studio returned an unreadable response. Please try again.',
              { cause },
            ),
        ),
      );
      if (response.status < 200 || response.status >= 300) {
        const message =
          data &&
          typeof data === 'object' &&
          !Array.isArray(data) &&
          'error' in data &&
          typeof data.error === 'string'
            ? data.error
            : fallback;
        return yield* Effect.fail(new StudioRequestError(message));
      }
      return data;
    }),
  ).pipe(
    Effect.provide(FetchHttpClient.layer),
    Effect.provideService(FetchHttpClient.Fetch, (input, init) => fetch(input, init)),
    Effect.provideService(HttpClient.TracerPropagationEnabled, false),
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: 'error' }),
  );
}
export function callTool(
  name: 'compose_generations',
  args?: Record<string, unknown>,
): Effect.Effect<GalleryPage, StudioRequestError>;
export function callTool(
  name: 'compose_bulk_status' | 'compose_poll_bulk',
  args?: Record<string, unknown>,
): Effect.Effect<GroupState, StudioRequestError>;
export function callTool(
  name: 'compose_status',
  args?: Record<string, unknown>,
): Effect.Effect<ConnectionState, StudioRequestError>;
export function callTool(
  name: string,
  args?: Record<string, unknown>,
): Effect.Effect<Schema.Json, StudioRequestError>;
export function callTool(name: string, args: Record<string, unknown> = {}) {
  const schema =
    name === 'compose_generations'
      ? GalleryPageSchema
      : name === 'compose_bulk_status' || name === 'compose_poll_bulk'
        ? GroupStateSchema
        : name === 'compose_status'
          ? ConnectionStateSchema
          : Schema.Json;
  return postJSON('/api/tool', { name, arguments: args }).pipe(
    Effect.flatMap((value) => Schema.decodeUnknownEffect(schema)(value)),
    Effect.mapError((cause) =>
      cause instanceof StudioRequestError
        ? cause
        : new StudioRequestError(
            'Studio returned an invalid response. Please try again.',
            { cause },
          ),
    ),
  );
}
