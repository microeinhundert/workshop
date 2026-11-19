import { Context, Effect, Option } from 'effect';
import { McpSchema, McpServer } from 'effect/ai';
import { HttpServerRequest } from 'effect/http';

import type { AuthenticationError } from '@/app/http/errors';
import { requireAuthenticatedUser, requireRequestUrl } from '@/app/http/request-guards';
import { asUser, CompositionService, type RequestServices, type StudioRequirements, UserData } from '@/app/studio-service';
import { measureToolCall } from '@/shared/lib/observability';
import type { ValidationError } from '@/shared/model/domain-errors';
import type { CredentialConfigurationError } from '@/shared/model/errors';

/**
 * Runs a Studio program for the authenticated user of the current request.
 */
export type ProvideStudio = <Value, Failure>(
  effect: Effect.Effect<Value, Failure, StudioRequirements>,
) => Effect.Effect<Value, AuthenticationError | CredentialConfigurationError | Failure | ValidationError, RequestServices>;

/**
 * Who calls an MCP tool: the public origin the tool's links are built on, and a runner that executes Studio
 * programs as the signed-in user of the request, on that request's storage.
 */
export class McpCaller extends Context.Service<
  McpCaller,
  {
    readonly origin: string;
    readonly provide: <Value, Failure>(effect: Effect.Effect<Value, Failure, StudioRequirements>) => Effect.Effect<Value, AuthenticationError | Failure | ValidationError>;
  }
>()('flux-person-compose-studio/app/mcp/mcp-caller/McpCaller') {}

/**
 * The failure of an MCP request whose URL cannot be parsed; the Workers runtime only hands over absolute URLs.
 */
const INVALID_REQUEST_URL = McpSchema.InvalidRequest.make({ message: 'Invalid request URL' });

/**
 * The caller of one HTTP request: its origin, and its user's programs run on the request's repositories and the
 * application's Studio facade.
 */
const callerOf = Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest) {
  const url = yield* Effect.mapError(Effect.fromResult(requireRequestUrl(request.originalUrl)), () => {
    return INVALID_REQUEST_URL;
  });

  const userData = yield* UserData;
  const studio = yield* CompositionService;
  const services = Context.make(UserData, userData).pipe(Context.add(CompositionService, studio));
  const identity = requireAuthenticatedUser(request.headers);

  return McpCaller.of({
    origin: url.origin,
    provide: (effect) => {
      return Effect.gen(function* () {
        const userId = yield* Effect.fromResult(identity);

        return yield* asUser(userId, effect).pipe(Effect.provideContext(services));
      });
    },
  });
});

/**
 * The caller of the running tool call. Every call reaches its tool through `callerMiddleware`; a tool reached any
 * other way is a wiring defect.
 */
export const currentCaller = Effect.gen(function* () {
  const caller = yield* Effect.serviceOption(McpCaller);

  if (Option.isNone(caller)) {
    return yield* Effect.die('An MCP tool ran without the caller middleware');
  }

  return caller.value;
});

/**
 * Runs one tool call as the caller of its HTTP request, with a completion entry once it produced a result.
 */
const callAsRequester = Effect.fnUntraced(function* (call: Effect.Effect<McpServer.MiddlewareSuccess, McpSchema.McpErrorBase, McpCaller>) {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const caller = yield* callerOf(request);
  const completed = yield* Effect.provideService(call, McpCaller, caller);
  yield* Effect.logInfo('compose_tool_completed');

  return completed;
});

/**
 * Runs every tool call as the caller of its HTTP request, measured on the tool metrics and with the tool name on
 * its logs.
 */
export const callerMiddleware = McpServer.middleware<{ readonly provides: McpCaller }>()(
  (call, options) => {
    return measureToolCall(options.target, callAsRequester(call)).pipe(Effect.annotateLogs({ tool: options.target }));
  },
  { global: true },
);
