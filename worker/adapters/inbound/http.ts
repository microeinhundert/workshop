import { Effect, Layer, Schema } from 'effect';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';
import { CompositionService } from '../../application/composition-service.ts';
import type { StudioLayer } from '../../application/layers.ts';
import { ValidationError } from '../../domain/errors.ts';
import { UnknownRecord } from '../../domain/schemas.ts';
import { GenerationRef } from '../../domain/identity.ts';
import {
  requireAuthenticatedUser,
  requireApiWrite,
  requireRequestMethod,
  requireDownloadPath,
  requireDownloadAsset,
} from './guards.ts';
import {
  jsonResponse,
  htmlResponse,
  imageResponse,
  previewImageResponse,
  errorResponse,
} from './responses.ts';
import { galleryPage, resultPage, batchPage } from './views.ts';
import { handleMcp } from './mcp.ts';
import { invokeTool } from './tool-router.ts';
import { present } from './tool-presenter.ts';
const Message = Schema.Struct({
  id: Schema.optionalKey(Schema.Unknown),
  method: Schema.String,
  params: Schema.optionalKey(
    Schema.Struct({
      protocolVersion: Schema.optionalKey(Schema.String),
      name: Schema.optionalKey(Schema.String),
      arguments: Schema.optionalKey(UnknownRecord),
    }),
  ),
});
const ToolRequest = Schema.Struct({
  name: Schema.String,
  arguments: Schema.optionalKey(UnknownRecord),
});
function readBody<A>(schema: Schema.Decoder<A>) {
  return HttpServerRequest.schemaBodyJson(schema).pipe(
    Effect.mapError(() => new ValidationError('Invalid JSON request')),
  );
}
function generationRef(url: URL) {
  return Effect.gen(function* () {
    const parts = yield* Effect.fromResult(
      requireDownloadPath(url.pathname.split('/')),
    );
    return yield* Effect.fromResult(GenerationRef.make(parts[2], parts[3]));
  });
}
export interface HttpOptions {
  layerFor: (user: string) => StudioLayer;
  html: string;
  resultHtml: string;
  galleryHtml: string;
  batchHtml: string;
}
export function createHttpHandler(options: HttpOptions) {
  const route = (
    path: HttpRouter.PathInput,
    action: (
      request: Request,
      url: URL,
      provide: <A, E>(
        effect: Effect.Effect<A, E, CompositionService>,
      ) => Effect.Effect<
        A,
        E | import('./errors.ts').AuthenticationError | ValidationError
      >,
    ) => Effect.Effect<
      Response,
      | import('../../application/errors.ts').StudioFailure
      | import('./errors.ts').InboundFailure,
      HttpServerRequest.HttpServerRequest
    >,
  ) =>
    HttpRouter.add('*', path, (source) =>
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.toWeb(source);
        const provide = <A, E>(program: Effect.Effect<A, E, CompositionService>) =>
          Effect.gen(function* () {
            const user = yield* Effect.fromResult(requireAuthenticatedUser(request));
            return yield* program.pipe(Effect.provide(options.layerFor(user)));
          });
        return yield* action(request, new URL(request.url), provide).pipe(
          Effect.match({
            onSuccess: HttpServerResponse.fromWeb,
            onFailure: (error) => HttpServerResponse.fromWeb(errorResponse(error)),
          }),
        );
      }).pipe(
        Effect.catchCause(() =>
          Effect.succeed(
            HttpServerResponse.fromWeb(
              jsonResponse({ error: 'Studio request failed' }, 500),
            ),
          ),
        ),
      ),
    );
  const routes = Layer.mergeAll(
    route('/mcp', (request, url, provide) =>
      Effect.gen(function* () {
        yield* Effect.fromResult(
          requireRequestMethod(
            request,
            'POST',
            request.method === 'GET' ? 'Method not allowed' : null,
          ),
        );
        const message = yield* readBody(Message);
        if (message.method.startsWith('notifications/'))
          return new Response(null, { status: 202 });
        const result = yield* handleMcp(message, url.origin, provide);
        return jsonResponse(
          result === undefined
            ? {
                jsonrpc: '2.0',
                id: message.id,
                error: { code: -32601, message: 'Method not found' },
              }
            : { jsonrpc: '2.0', id: message.id, result },
        );
      }),
    ),
    ...(['/', '/generations'] as const).map((path) =>
      route(path, (request) =>
        Effect.gen(function* () {
          yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
          yield* Effect.fromResult(requireAuthenticatedUser(request));
          return galleryPage(options.galleryHtml);
        }),
      ),
    ),
    route('/batches/*', (request, url, provide) =>
      Effect.gen(function* () {
        yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
        const ref = yield* generationRef(url);
        yield* provide(
          Effect.flatMap(CompositionService, (studio) => studio.bulkStatus(ref)),
        );
        return batchPage(options.batchHtml, ref);
      }),
    ),
    route('/results/*', (request, url, provide) =>
      Effect.gen(function* () {
        yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
        const ref = yield* generationRef(url);
        const value = yield* provide(
          Effect.flatMap(CompositionService, (studio) => studio.preview(ref)),
        );
        return resultPage(
          options.resultHtml,
          ref,
          value.result,
          value.prompt_details,
          value.image_dimensions,
        );
      }),
    ),
    route('/image/*', (request, url, provide) =>
      Effect.gen(function* () {
        yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
        const ref = yield* generationRef(url);
        const asset = yield* provide(
          Effect.flatMap(CompositionService, (studio) =>
            studio.image(
              ref,
              url.searchParams.get('width') ?? undefined,
              url.searchParams.get('view') ?? undefined,
            ),
          ),
        );
        return yield* previewImageResponse(asset, request.headers.get('if-none-match'));
      }),
    ),
    route('/download/*', (request, url, provide) =>
      Effect.gen(function* () {
        yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
        const ref = yield* generationRef(url);
        const asset = yield* provide(
          Effect.flatMap(CompositionService, (studio) => studio.download(ref)),
        );
        return imageResponse(yield* Effect.fromResult(requireDownloadAsset(asset)));
      }),
    ),
    route('/api/*', (request, url, provide) =>
      Effect.gen(function* () {
        yield* Effect.fromResult(requireApiWrite(request, url));
        if (url.pathname === '/api/connect') {
          const body = yield* readBody(Schema.Struct({ key: Schema.String }));
          return jsonResponse(
            yield* provide(
              Effect.flatMap(CompositionService, (studio) => studio.connect(body.key)),
            ),
          );
        }
        if (url.pathname === '/api/disconnect')
          return jsonResponse(
            yield* provide(
              Effect.flatMap(CompositionService, (studio) => studio.disconnect()),
            ),
          );
        if (url.pathname === '/api/tool') {
          const body = yield* readBody(ToolRequest);
          return jsonResponse(
            yield* present(
              yield* provide(invokeTool(body.name, body.arguments || {})),
              url.origin,
            ),
          );
        }
        return jsonResponse({ error: 'Not found' }, 404);
      }),
    ),
    route('/connect', (request, url) =>
      Effect.gen(function* () {
        yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
        return htmlResponse(options.html.replaceAll('__ORIGIN__', url.origin));
      }),
    ),
    HttpRouter.add(
      '*',
      '*',
      HttpServerResponse.fromWeb(new Response('Not found', { status: 404 })),
    ),
  );
  return (request: Request) =>
    Effect.runPromise(
      Effect.acquireUseRelease(
        Effect.sync(() => HttpRouter.toWebHandler(routes, { disableLogger: true })),
        (web) => Effect.promise(() => web.handler(request)),
        (web) => Effect.promise(web.dispose),
      ),
    );
}
