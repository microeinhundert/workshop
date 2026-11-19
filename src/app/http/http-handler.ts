import { Effect, Layer, Option, Result, Schema, String } from 'effect';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { defectResponse } from '@/app/http/defect-response';
import type { InboundFailure } from '@/app/http/errors';
import { ConnectionRequestSchema } from '@/app/http/form-bodies';
import { requireAuthenticatedUser, requireRequestMethod, requireRequestUrl } from '@/app/http/request-guards';
import { errorResponse, UNCACHED_RESPONSE_OPTIONS } from '@/app/http/responses';
import { handleMcp, McpMessageSchema, type ProvideStudio } from '@/app/mcp/mcp-handler';
import { invokeTool } from '@/app/mcp/tool-router';
import { asUser, CompositionService, type RequestServices, type Studio, type UserPorts } from '@/app/studio-service';
import { ValidationError } from '@/shared/model/domain-errors';
import type { StudioFailure } from '@/shared/model/errors';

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
    return HttpServerResponse.jsonUnsafe({ error: { code: METHOD_NOT_FOUND_CODE, message: 'Method not found' }, id: message.id, jsonrpc: '2.0' }, UNCACHED_RESPONSE_OPTIONS);
  }

  return HttpServerResponse.jsonUnsafe({ id: message.id, jsonrpc: '2.0', result: result.value }, UNCACHED_RESPONSE_OPTIONS);
});

/**
 * Saves the BFL API key sent in the request body.
 */
const connect = Effect.fnUntraced(function* (provide: ProvideStudio) {
  const body = yield* readBody(ConnectionRequestSchema);

  const data = yield* provide(
    withStudio((studio) => {
      return studio.connect(body.key);
    }),
  );

  return HttpServerResponse.jsonUnsafe(data, UNCACHED_RESPONSE_OPTIONS);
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

  return HttpServerResponse.jsonUnsafe(data, UNCACHED_RESPONSE_OPTIONS);
});

/**
 * Invokes a tool by name and answers with its presented result as JSON.
 */
const callTool = Effect.fnUntraced(function* (url: URL, provide: ProvideStudio) {
  const body = yield* readBody(ToolRequestSchema);
  const present = yield* provide(invokeTool(body.name, body.arguments));
  const reply = yield* present(url.origin);

  return HttpServerResponse.text(reply.json, { ...UNCACHED_RESPONSE_OPTIONS, contentType: 'application/json' });
});

/**
 * Runs Studio programs on the repositories of the request's authenticated user, failing first when nobody is signed in.
 */
const provideFor = (request: HttpServerRequest.HttpServerRequest): ProvideStudio => {
  return (program) => {
    return Effect.gen(function* () {
      const user = yield* Effect.fromResult(requireAuthenticatedUser(request.headers));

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
 * Registers an action for one method and path; its logs carry the method and route, and defects become an opaque,
 * reported 500.
 */
const route = (method: '*' | 'POST', path: HttpRouter.PathInput, action: RouteAction) => {
  return HttpRouter.add(method, path, (request) => {
    return respond(request, action).pipe(Effect.catchCause(defectResponse), Effect.annotateLogs({ method: request.method, route: path }), Effect.withLogSpan('request'));
  });
};

/**
 * The MCP endpoint: stateless JSON-RPC over `POST /mcp`.
 */
const mcpRoutes = route('*', '/mcp', handleMcpRequest);

/**
 * The same-origin JSON API used by Studio pages, with a JSON 404 for any other API path; the Remix router admits
 * only same-origin `POST` requests here.
 */
const studioApiRoutes = Layer.mergeAll(
  route('POST', '/api/connect', (_request, _url, provide) => {
    return connect(provide);
  }),
  route('POST', '/api/disconnect', (_request, _url, provide) => {
    return disconnect(provide);
  }),
  route('POST', '/api/tool', (_request, url, provide) => {
    return callTool(url, provide);
  }),
  HttpRouter.add('*', '*', HttpServerResponse.setStatus(HttpServerResponse.jsonUnsafe({ error: 'Not found' }, UNCACHED_RESPONSE_OPTIONS), 404)),
);

/**
 * The Effect HTTP routes the Remix router delegates `/mcp` and `/api/*` to.
 */
export const apiRoutes = Layer.mergeAll(mcpRoutes, studioApiRoutes);
