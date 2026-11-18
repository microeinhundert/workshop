import { Effect, Layer, Option, Result, Schema } from 'effect';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { defectResponse } from '@/app/http/defect-response';
import type { InboundFailure } from '@/app/http/errors';
import { requireApiWrite, requireAuthenticatedUser, requireDownloadAsset, requireDownloadPath, requireRequestMethod } from '@/app/http/request-guards';
import { errorResponse, imageResponse, jsonResponse, previewImageResponse } from '@/app/http/responses';
import { handleMcp, type ProvideStudio } from '@/app/mcp/mcp-handler';
import { present } from '@/app/mcp/tool-presenter';
import { invokeTool } from '@/app/mcp/tool-router';
import type { StudioLayer } from '@/app/studio-layer';
import { CompositionService, type Studio } from '@/app/studio-service';
import { ValidationError } from '@/shared/model/domain-errors';
import type { StudioFailure } from '@/shared/model/errors';
import { GenerationRef } from '@/shared/model/identity';
import { UnknownRecord } from '@/shared/model/schemas';

const ConnectRequestSchema = Schema.Struct({ key: Schema.String });

const McpMessageSchema = Schema.Struct({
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

const ToolRequestSchema = Schema.Struct({
  arguments: Schema.optionalKey(UnknownRecord),
  name: Schema.String,
});

const METHOD_NOT_FOUND_CODE = -32_601;

export interface HttpOptions {
  layerFor: (user: string) => StudioLayer;
}

type RouteAction = (request: Request, url: URL, provide: ProvideStudio) => Effect.Effect<Response, InboundFailure | StudioFailure, HttpServerRequest.HttpServerRequest>;

const readBody = <Body>(schema: Schema.Decoder<Body>) => {
  return HttpServerRequest.schemaBodyJson(schema).pipe(
    Effect.mapError(() => {
      return new ValidationError('Invalid JSON request');
    }),
  );
};

const withStudio = <Value, Failure>(operation: (studio: Studio) => Effect.Effect<Value, Failure>) => {
  return Effect.gen(function* () {
    const studio = yield* CompositionService;
    return yield* operation(studio);
  });
};

const searchParam = (url: URL, name: string) => {
  return Option.getOrUndefined(Option.fromNullishOr(url.searchParams.get(name)));
};

const generationRef = Effect.fnUntraced(function* (url: URL) {
  const parts = yield* Effect.fromResult(requireDownloadPath(url.pathname.split('/')));
  return yield* Effect.fromResult(GenerationRef.make(parts[2], parts[3]));
});

const handleMcpRequest = Effect.fnUntraced(function* (request: Request, url: URL, provide: ProvideStudio) {
  const rejectionBody = request.method === 'GET' ? 'Method not allowed' : null;
  yield* Effect.fromResult(requireRequestMethod(request, 'POST', rejectionBody));
  const message = yield* readBody(McpMessageSchema);
  if (message.method.startsWith('notifications/')) {
    return new Response(null, { status: 202 });
  }
  const result = yield* handleMcp(message, url.origin, provide);
  if (Option.isNone(result)) {
    return jsonResponse({ error: { code: METHOD_NOT_FOUND_CODE, message: 'Method not found' }, id: message.id, jsonrpc: '2.0' });
  }
  return jsonResponse({ id: message.id, jsonrpc: '2.0', result: result.value });
});

const handleImageRequest = Effect.fnUntraced(function* (request: Request, url: URL, provide: ProvideStudio) {
  yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
  const ref = yield* generationRef(url);
  const asset = yield* provide(
    withStudio((studio) => {
      return studio.image(ref, searchParam(url, 'width'), searchParam(url, 'view'));
    }),
  );
  return yield* previewImageResponse(asset, request.headers.get('if-none-match'));
});

const handleDownloadRequest = Effect.fnUntraced(function* (request: Request, url: URL, provide: ProvideStudio) {
  yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
  const ref = yield* generationRef(url);
  const asset = yield* provide(
    withStudio((studio) => {
      return studio.download(ref);
    }),
  );
  return imageResponse(yield* Effect.fromResult(requireDownloadAsset(asset)));
});

const connect = Effect.fnUntraced(function* (provide: ProvideStudio) {
  const body = yield* readBody(ConnectRequestSchema);
  const data = yield* provide(
    withStudio((studio) => {
      return studio.connect(body.key);
    }),
  );
  return jsonResponse(data);
});

const disconnect = Effect.fnUntraced(function* (provide: ProvideStudio) {
  const data = yield* provide(
    withStudio((studio) => {
      return studio.disconnect();
    }),
  );
  return jsonResponse(data);
});

const callTool = Effect.fnUntraced(function* (url: URL, provide: ProvideStudio) {
  const body = yield* readBody(ToolRequestSchema);
  const data = yield* provide(invokeTool(body.name, body.arguments ?? {}));
  return jsonResponse(yield* present(data, url.origin));
});

const handleApiRequest = Effect.fnUntraced(function* (request: Request, url: URL, provide: ProvideStudio) {
  yield* Effect.fromResult(requireApiWrite(request, url));
  if (url.pathname === '/api/connect') {
    return yield* connect(provide);
  }
  if (url.pathname === '/api/disconnect') {
    return yield* disconnect(provide);
  }
  if (url.pathname === '/api/tool') {
    return yield* callTool(url, provide);
  }
  return jsonResponse({ error: 'Not found' }, 404);
});

/** Routes MCP, image, download and API requests through the Effect HTTP router. */
export const createHttpHandler = (options: HttpOptions) => {
  const provideFor = (request: Request): ProvideStudio => {
    return (program) => {
      return Effect.gen(function* () {
        const user = yield* Effect.fromResult(requireAuthenticatedUser(request));
        return yield* program.pipe(Effect.provide(options.layerFor(user)));
      });
    };
  };

  const route = (path: HttpRouter.PathInput, action: RouteAction) => {
    return HttpRouter.add('*', path, (source) => {
      return Effect.gen(function* () {
        const request = yield* HttpServerRequest.toWeb(source);
        const outcome = yield* Effect.result(action(request, new URL(request.url), provideFor(request)));
        if (Result.isFailure(outcome)) {
          return HttpServerResponse.fromWeb(errorResponse(outcome.failure));
        }
        return HttpServerResponse.fromWeb(outcome.success);
      }).pipe(
        Effect.catchCause((cause) => {
          return Effect.map(defectResponse(cause, { method: source.method }, path), HttpServerResponse.fromWeb);
        }),
      );
    });
  };

  const routes = Layer.mergeAll(
    route('/mcp', handleMcpRequest),
    route('/image/*', handleImageRequest),
    route('/download/*', handleDownloadRequest),
    route('/api/*', handleApiRequest),
    HttpRouter.add('*', '*', HttpServerResponse.fromWeb(new Response('Not found', { status: 404 }))),
  );

  return async (request: Request) => {
    return await Effect.runPromise(
      Effect.acquireUseRelease(
        Effect.sync(() => {
          return HttpRouter.toWebHandler(routes, { disableLogger: true });
        }),
        (web) => {
          return Effect.promise(async () => {
            return await web.handler(request);
          });
        },
        (web) => {
          return Effect.promise(async () => {
            await web.dispose();
          });
        },
      ),
    );
  };
};
