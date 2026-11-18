import { Effect, Layer, Schema } from 'effect';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { defectResponse } from '@/app/http/defect-response';
import { requireApiWrite, requireAuthenticatedUser, requireDownloadAsset, requireDownloadPath, requireRequestMethod } from '@/app/http/request-guards';
import { errorResponse, imageResponse, jsonResponse, previewImageResponse } from '@/app/http/responses';
import { handleMcp } from '@/app/mcp/mcp-handler';
import { present } from '@/app/mcp/tool-presenter';
import { invokeTool } from '@/app/mcp/tool-router';
import type { StudioLayer } from '@/app/studio-layer';
import { CompositionService } from '@/app/studio-service';
import { ValidationError } from '@/shared/model/domain-errors';
import { GenerationRef } from '@/shared/model/identity';
import { UnknownRecord } from '@/shared/model/schemas';

const Message = Schema.Struct({
  id: Schema.optionalKey(Schema.Unknown),
  method: Schema.String,
  params: Schema.optionalKey(
    Schema.Struct({
      arguments: Schema.optionalKey(UnknownRecord),
      name: Schema.optionalKey(Schema.String),
      protocolVersion: Schema.optionalKey(Schema.String),
    }),
  ),
});

const ToolRequest = Schema.Struct({
  arguments: Schema.optionalKey(UnknownRecord),
  name: Schema.String,
});

function readBody<A>(schema: Schema.Decoder<A>) {
  return HttpServerRequest.schemaBodyJson(schema).pipe(
    Effect.mapError(() => {
      return new ValidationError('Invalid JSON request');
    }),
  );
}

function generationRef(url: URL) {
  return Effect.gen(function* () {
    const parts = yield* Effect.fromResult(requireDownloadPath(url.pathname.split('/')));
    return yield* Effect.fromResult(GenerationRef.make(parts[2], parts[3]));
  });
}

export interface HttpOptions {
  layerFor: (user: string) => StudioLayer;
}

export function createHttpHandler(options: HttpOptions) {
  const route = (
    path: HttpRouter.PathInput,
    action: (
      request: Request,
      url: URL,
      provide: <A, E>(effect: Effect.Effect<A, E, CompositionService>) => Effect.Effect<A, E | import('@/app/http/errors').AuthenticationError | ValidationError>,
    ) => Effect.Effect<Response, import('@/app/http/errors').InboundFailure | import('@/shared/model/errors').StudioFailure, HttpServerRequest.HttpServerRequest>,
  ) => {
    return HttpRouter.add('*', path, (source) =>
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
      }).pipe(Effect.catchCause((cause) => defectResponse(cause, { method: source.method }, String(path)).pipe(Effect.map(HttpServerResponse.fromWeb)))),
    );
  };
  const routes = Layer.mergeAll(
    route('/mcp', (request, url, provide) => {
      return Effect.gen(function* () {
        yield* Effect.fromResult(requireRequestMethod(request, 'POST', request.method === 'GET' ? 'Method not allowed' : null));
        const message = yield* readBody(Message);
        if (message.method.startsWith('notifications/')) return new Response(null, { status: 202 });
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
      });
    }),
    route('/image/*', (request, url, provide) => {
      return Effect.gen(function* () {
        yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
        const ref = yield* generationRef(url);
        const asset = yield* provide(Effect.flatMap(CompositionService, (studio) => studio.image(ref, url.searchParams.get('width') ?? undefined, url.searchParams.get('view') ?? undefined)));
        return yield* previewImageResponse(asset, request.headers.get('if-none-match'));
      });
    }),
    route('/download/*', (request, url, provide) => {
      return Effect.gen(function* () {
        yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
        const ref = yield* generationRef(url);
        const asset = yield* provide(Effect.flatMap(CompositionService, (studio) => studio.download(ref)));
        return imageResponse(yield* Effect.fromResult(requireDownloadAsset(asset)));
      });
    }),
    route('/api/*', (request, url, provide) => {
      return Effect.gen(function* () {
        yield* Effect.fromResult(requireApiWrite(request, url));
        if (url.pathname === '/api/connect') {
          const body = yield* readBody(Schema.Struct({ key: Schema.String }));
          return jsonResponse(yield* provide(Effect.flatMap(CompositionService, (studio) => studio.connect(body.key))));
        }
        if (url.pathname === '/api/disconnect') return jsonResponse(yield* provide(Effect.flatMap(CompositionService, (studio) => studio.disconnect())));
        if (url.pathname === '/api/tool') {
          const body = yield* readBody(ToolRequest);
          return jsonResponse(yield* present(yield* provide(invokeTool(body.name, body.arguments || {})), url.origin));
        }
        return jsonResponse({ error: 'Not found' }, 404);
      });
    }),
    HttpRouter.add('*', '*', HttpServerResponse.fromWeb(new Response('Not found', { status: 404 }))),
  );
  return async (request: Request) => {
    return Effect.runPromise(
      Effect.acquireUseRelease(
        Effect.sync(() => HttpRouter.toWebHandler(routes, { disableLogger: true })),
        (web) => Effect.promise(async () => web.handler(request)),
        (web) => Effect.promise(web.dispose),
      ),
    );
  };
}
