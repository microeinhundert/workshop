import { Effect, Layer, Option, Result, Schema, String } from 'effect';
import { Headers, HttpRouter, HttpServerRequest, HttpServerResponse, Url, UrlParams } from 'effect/http';

import { defectResponse } from '@/app/http/defect-response';
import type { InboundFailure } from '@/app/http/errors';
import { requireApiWrite, requireAuthenticatedUser, requireDownloadAsset, requireDownloadPath, requireRequestMethod, requireRequestUrl } from '@/app/http/request-guards';
import { errorResponse, imageResponse, JSON_RESPONSE_OPTIONS, previewImageResponse } from '@/app/http/responses';
import { handleMcp, McpMessageSchema, type ProvideStudio } from '@/app/mcp/mcp-handler';
import { invokeTool } from '@/app/mcp/tool-router';
import { asUser, CompositionService, type RequestServices, type Studio, type UserPorts } from '@/app/studio-service';
import { ValidationError } from '@/shared/model/domain-errors';
import type { StudioFailure } from '@/shared/model/errors';
import { requireGenerationRef } from '@/shared/model/identity';

/**
 * Body of `POST /api/connect`: the user's BFL API key.
 */
const ConnectRequestSchema = Schema.Struct({ key: Schema.String });

/**
 * Body of `POST /api/tool`, which lets Studio pages call the same tools as the MCP client; absent arguments decode as empty.
 */
const ToolRequestSchema = Schema.Struct({
  arguments: Schema.JsonObject.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  name: Schema.String,
});

/**
 * JSON-RPC error code for a method the server does not implement.
 */
const METHOD_NOT_FOUND_CODE = -32_601;

type RouteAction = (
  request: HttpServerRequest.HttpServerRequest,
  url: URL,
  provide: ProvideStudio,
) => Effect.Effect<HttpServerResponse.HttpServerResponse, InboundFailure | StudioFailure, HttpServerRequest.HttpServerRequest | RequestServices>;

/**
 * Decodes the JSON request body, reporting any parse or shape problem as one validation error.
 */
const readBody = <Body>(schema: Schema.Decoder<Body>) => {
  return HttpServerRequest.schemaBodyJson(schema).pipe(
    Effect.mapError(() => {
      return ValidationError.make({ message: 'Invalid JSON request' });
    }),
  );
};

/**
 * Runs one operation against the Studio facade of the current user.
 */
const withStudio = <Value, Failure>(operation: (studio: Studio) => Effect.Effect<Value, Failure, UserPorts>) => {
  return Effect.gen(function* () {
    const studio = yield* CompositionService;

    return yield* operation(studio);
  });
};

/**
 * A query parameter's first value, or `undefined` when it is absent.
 */
const searchParam = (url: URL, name: string) => {
  return Option.getOrUndefined(UrlParams.getFirst(Url.urlParams(url), name));
};

/**
 * Reads the generation addressed by an `/image/<draftId>/<requestId>` or `/download/...` path.
 */
const generationRef = Effect.fnUntraced(function* (url: URL) {
  const parts = yield* Effect.fromResult(requireDownloadPath(String.split(url.pathname, '/')));

  return yield* Effect.fromResult(requireGenerationRef(parts[2], parts[3]));
});

/**
 * Answers one JSON-RPC message; notifications are acknowledged without a body.
 */
const handleMcpRequest = Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest, url: URL, provide: ProvideStudio) {
  yield* Effect.fromResult(requireRequestMethod(request, 'POST'));
  const message = yield* readBody(McpMessageSchema);

  if (String.startsWith('notifications/')(message.method)) {
    return HttpServerResponse.empty({ status: 202 });
  }

  const result = yield* handleMcp(message, url.origin, provide);

  if (Option.isNone(result)) {
    return HttpServerResponse.jsonUnsafe({ error: { code: METHOD_NOT_FOUND_CODE, message: 'Method not found' }, id: message.id, jsonrpc: '2.0' }, JSON_RESPONSE_OPTIONS);
  }

  return HttpServerResponse.jsonUnsafe({ id: message.id, jsonrpc: '2.0', result: result.value }, JSON_RESPONSE_OPTIONS);
});

/**
 * Serves a cached or freshly rendered preview of a finished generation.
 */
const handleImageRequest = Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest, url: URL, provide: ProvideStudio) {
  yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
  const ref = yield* generationRef(url);

  const asset = yield* provide(
    withStudio((studio) => {
      return studio.image(ref, searchParam(url, 'width'), searchParam(url, 'view'));
    }),
  );

  return yield* previewImageResponse(asset, Headers.get(request.headers, 'if-none-match'));
});

/**
 * Streams the original image of a finished generation as a download.
 */
const handleDownloadRequest = Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest, url: URL, provide: ProvideStudio) {
  yield* Effect.fromResult(requireRequestMethod(request, 'GET'));
  const ref = yield* generationRef(url);

  const asset = yield* provide(
    withStudio((studio) => {
      return studio.download(ref);
    }),
  );

  const download = yield* Effect.fromResult(requireDownloadAsset(asset));

  return imageResponse(download);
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

  return HttpServerResponse.jsonUnsafe(data, JSON_RESPONSE_OPTIONS);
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

  return HttpServerResponse.jsonUnsafe(data, JSON_RESPONSE_OPTIONS);
});

/**
 * Invokes a tool by name and answers with its presented result as JSON.
 */
const callTool = Effect.fnUntraced(function* (url: URL, provide: ProvideStudio) {
  const body = yield* readBody(ToolRequestSchema);
  const present = yield* provide(invokeTool(body.name, body.arguments));
  const reply = yield* present(url.origin);

  return HttpServerResponse.text(reply.json, { ...JSON_RESPONSE_OPTIONS, contentType: 'application/json' });
});

/**
 * Dispatches the same-origin JSON API used by Studio pages.
 */
const handleApiRequest = Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest, url: URL, provide: ProvideStudio) {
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

  return HttpServerResponse.setStatus(HttpServerResponse.jsonUnsafe({ error: 'Not found' }, JSON_RESPONSE_OPTIONS), 404);
});

/**
 * Runs Studio programs on the repositories of the request's authenticated user, failing first when nobody is signed in.
 */
const provideFor = (request: HttpServerRequest.HttpServerRequest): ProvideStudio => {
  return (program) => {
    return Effect.gen(function* () {
      const user = yield* Effect.fromResult(requireAuthenticatedUser(request));

      return yield* asUser(user, program);
    });
  };
};

/**
 * Runs a route action for a web request and turns its typed failures into HTTP error responses.
 */
const respond = Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest, action: RouteAction) {
  const outcome = yield* Effect.result(
    Effect.gen(function* () {
      const url = yield* Effect.fromResult(requireRequestUrl(request.originalUrl));

      return yield* action(request, url, provideFor(request));
    }),
  );

  if (Result.isFailure(outcome)) {
    return errorResponse(outcome.failure);
  }

  return outcome.success;
});

/**
 * Registers an action for every method on a path; its logs carry the method and route, and defects become an opaque,
 * reported 500.
 */
const route = (path: HttpRouter.PathInput, action: RouteAction) => {
  return HttpRouter.add('*', path, (request) => {
    return respond(request, action).pipe(Effect.catchCause(defectResponse), Effect.annotateLogs({ method: request.method, route: path }), Effect.withLogSpan('request'));
  });
};

/**
 * The router of every API path (MCP, API, images and downloads), with a plain-text 404 for anything else.
 */
export const apiRoutes = Layer.mergeAll(
  route('/mcp', handleMcpRequest),
  route('/image/*', handleImageRequest),
  route('/download/*', handleDownloadRequest),
  route('/api/*', handleApiRequest),
  HttpRouter.add('*', '*', HttpServerResponse.raw('Not found', { status: 404 })),
);
