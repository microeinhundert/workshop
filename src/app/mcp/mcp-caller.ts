import { Cause, Context, Effect, Option } from 'effect';
import { McpSchema, McpServer } from 'effect/ai';
import { HttpServerRequest } from 'effect/http';

import { reportDefect } from '@/app/http/defect-response';
import type { AuthenticationError } from '@/app/http/errors';
import { requireAuthenticatedUser, requireRequestUrl } from '@/app/http/request-guards';
import { asUser, CompositionService, type StudioRequirements, UserData } from '@/app/studio-service';
import { measureToolCall } from '@/shared/lib/observability';
import type { ValidationError } from '@/shared/model/domain-errors';
import { OperationError } from '@/shared/model/errors';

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
 * Reports a defect through the application's error reporters, which log only its error type, and succeeds with
 * the message a caller sees instead of the defect's message or stack: an opaque failure with the report's request id.
 */
const reportedDefectMessage = Effect.fnUntraced(function* (cause: Cause.Cause<never>) {
  const requestId = yield* reportDefect(cause);

  return `Studio request failed (request id ${requestId})`;
});

/**
 * Recovers from a program's defects by reporting them and failing with the given failure, so no MCP server path
 * ever logs a raw cause.
 */
const failingDefectsWith = <Reported>(failure: (message: string) => Reported) => {
  return <Value, Failure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.catchDefect(program, (defect) => {
      return Effect.flatMap(reportedDefectMessage(Cause.die(defect)), (message) => {
        return Effect.fail(failure(message));
      });
    });
  };
};

/**
 * Fails a tool's program that hit a defect with an opaque operation failure, reported like the HTTP routes report
 * theirs; the toolkit would otherwise log the raw cause before any middleware sees it.
 */
export const reportingDefects = failingDefectsWith((message) => {
  return OperationError.make({ message });
});

/**
 * Rejects a tool call whose plumbing outside the tool's program hit a defect with a reported internal error, which
 * the MCP server answers without logging the raw cause.
 */
const rejectingDefects = failingDefectsWith((message) => {
  return McpSchema.InternalError.make({ message });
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
 * Runs one tool call as the caller of its HTTP request, with a completion entry once it produced a result; a defect
 * rejects the call as a reported internal error.
 */
const callAsRequester = Effect.fnUntraced(function* (call: Effect.Effect<McpServer.MiddlewareSuccess, McpSchema.McpErrorBase, McpCaller>) {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const caller = yield* callerOf(request);
  const completed = yield* Effect.provideService(call, McpCaller, caller);
  yield* Effect.logInfo('compose_tool_completed');

  return completed;
}, rejectingDefects);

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
