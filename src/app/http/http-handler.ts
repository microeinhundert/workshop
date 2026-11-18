import { Effect, Layer, Option, Result, Schema } from 'effect';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { defectResponse } from '@/app/http/defect-response';
import type { InboundFailure } from '@/app/http/errors';
import { requireApiWrite, requireAuthenticatedUser, requireDownloadAsset, requireDownloadPath, requireRequestMethod } from '@/app/http/request-guards';
import { errorResponse, imageResponse, jsonResponse, previewImageResponse } from '@/app/http/responses';
import { handleMcp, type ProvideStudio } from '@/app/mcp/mcp-handler';
import { present } from '@/app/mcp/tool-presenter';
import { invokeTool } from '@/app/mcp/tool-router';
import { CompositionService, type Studio, type StudioLayer } from '@/app/studio-service';
import { ValidationError } from '@/shared/model/domain-errors';
import type { StudioFailure } from '@/shared/model/errors';
import { GenerationRef } from '@/shared/model/identity';
import { UnknownRecord } from '@/shared/model/schemas';

/**
 * Body of `POST /api/connect`: the user's BFL API key.
 */
const ConnectRequestSchema = Schema.Struct({ key: Schema.String });

/**
 * The JSON-RPC message fields the MCP endpoint reads; anything else in the envelope is ignored.
 */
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

/**
 * Body of `POST /api/tool`, which lets Studio pages call the same tools as the MCP client.
 */
const ToolRequestSchema = Schema.Struct({
  arguments: Schema.optionalKey(UnknownRecord),
  name: Schema.String,
});

/**
 * JSON-RPC error code for a method the server does not implement.
 */
const METHOD_NOT_FOUND_CODE = -32_601;

export interface HttpOptions {
  layerFor: (user: string) => StudioLayer;
}

type RouteAction = (request: Request, url: URL, provide: ProvideStudio) => Effect.Effect<Response, InboundFailure | StudioFailure, HttpServerRequest.HttpServerRequest>;

/**
 * Decodes the JSON request body, reporting any parse or shape problem as one validation error.
 */
const readBody = <Body>(schema: Schema.Decoder<Body>) => {
  return HttpServerRequest.schemaBodyJson(schema).pipe(
    Effect.mapError(() => {
      return new ValidationError('Invalid JSON request');
    }),
  );
};

/**
 * Runs one operation against the Studio facade of the current user.
 */
const withStudio = <Value, Failure>(operation: (studio: Studio) => Effect.Effect<Value, Failure>) => {
  return Effect.gen(function* () {
    const studio = yield* CompositionService;

    return yield* operation(studio);
  });
};

/**
 * A query parameter's value, or `undefined` when it is absent.
 */
const searchParam = (url: URL, name: string) => {
  return Option.getOrUndefined(Option.fromNullishOr(url.searchParams.get(name)));
};

/**
 * Reads the generation addressed by an `/image/<draftId>/<requestId>` or `/download/...` path.
 */
const generationRef = Effect.fnUntraced(function* (url: URL) {
  const parts = yield* Effect.fromResult(requireDownloadPath(url.pathname.split('/')));

  return yield* Effect.fromResult(GenerationRef.make(parts[2], parts[3]));
});

/**
 * Answers one JSON-RPC message; notifications are acknowledged without a body.
 */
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

/**
 * Serves a cached or freshly rendered preview of a finished generation.
 */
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

/**
 * Streams the original image of a finished generation as a download.
 */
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

/**
 * Saves the BFL API key sent in the request body.
 */
const connect = Effect.fnUntraced(function* (provide: ProvideStudio) {
  const body = yield* readBody(ConnectRequestSchema);

  const data = yield* provide(
    withStudio((studio) => {
      return studio.connect(body.key);
    }),
  );

  return jsonResponse(data);
});

/**
 * Removes the user's saved BFL API key.
 */
const disconnect = Effect.fnUntraced(function* (provide: ProvideStudio) {
  const data = yield* provide(
    withStudio((studio) => {
      return studio.disconnect();
    }),
  );

  return jsonResponse(data);
});

/**
 * Invokes a tool by name and answers with its presented transport data.
 */
const callTool = Effect.fnUntraced(function* (url: URL, provide: ProvideStudio) {
  const body = yield* readBody(ToolRequestSchema);
  const data = yield* provide(invokeTool(body.name, body.arguments ?? {}));

  return jsonResponse(yield* present(data, url.origin));
});

/**
 * Dispatches the same-origin JSON API used by Studio pages.
 */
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

/**
 * Provides Studio programs with the layer of the request's authenticated user, failing first when nobody is signed in.
 */
const provideFor = (options: HttpOptions, request: Request): ProvideStudio => {
  return (program) => {
    return Effect.gen(function* () {
      const user = yield* Effect.fromResult(requireAuthenticatedUser(request));

      return yield* program.pipe(Effect.provide(options.layerFor(user)));
    });
  };
};

/**
 * Runs a route action for a web request and turns its typed failures into HTTP error responses.
 */
const respond = Effect.fnUntraced(function* (options: HttpOptions, request: Request, action: RouteAction) {
  const outcome = yield* Effect.result(action(request, new URL(request.url), provideFor(options, request)));

  if (Result.isFailure(outcome)) {
    return errorResponse(outcome.failure);
  }

  return outcome.success;
});

/**
 * Registers an action for every method on a path; defects become an opaque, logged 500.
 */
const route = (options: HttpOptions, path: HttpRouter.PathInput, action: RouteAction) => {
  return HttpRouter.add('*', path, (source) => {
    return Effect.gen(function* () {
      const request = yield* HttpServerRequest.toWeb(source);

      return HttpServerResponse.fromWeb(yield* respond(options, request, action));
    }).pipe(
      Effect.catchCause((cause) => {
        return Effect.map(defectResponse(cause, { method: source.method }, path), HttpServerResponse.fromWeb);
      }),
    );
  });
};

/**
 * The router of every API path, with a plain-text 404 for anything else.
 */
const httpRoutes = (options: HttpOptions) => {
  return Layer.mergeAll(
    route(options, '/mcp', handleMcpRequest),
    route(options, '/image/*', handleImageRequest),
    route(options, '/download/*', handleDownloadRequest),
    route(options, '/api/*', handleApiRequest),
    HttpRouter.add('*', '*', HttpServerResponse.fromWeb(new Response('Not found', { status: 404 }))),
  );
};

/**
 * Serves one request with a web handler built from the routes and disposed once the response is ready.
 */
const serveRequest = (routes: ReturnType<typeof httpRoutes>, request: Request) => {
  return Effect.acquireUseRelease(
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
  );
};

/**
 * Routes MCP, image, download and API requests through the Effect HTTP router.
 */
export const createHttpHandler = (options: HttpOptions) => {
  const routes = httpRoutes(options);

  return async (request: Request) => {
    return await Effect.runPromise(serveRequest(routes, request));
  };
};
