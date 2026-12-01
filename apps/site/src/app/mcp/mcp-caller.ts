import { Cause, Context, Effect, flow, Function, Option, Result } from 'effect';
import { McpSchema, McpServer } from 'effect/ai';
import { SecureRandom } from 'effect/crypto';
import { HttpServerRequest, Url } from 'effect/http';

import { requireAuthenticatedUser } from '#src/app/http/authenticated-user.ts';
import { reportDefect } from '#src/app/http/defect-reporting.ts';
import type { AuthenticationError } from '#src/app/http/inbound-failures.ts';
import type { StudioRequirements } from '#src/app/lib/studio-requirements.ts';
import { StudioService } from '#src/app/lib/studio-service.ts';
import { UserData } from '#src/app/lib/user-data.ts';
import type { LinkedView } from '#src/app/views/linked-view.ts';
import { view } from '#src/app/views/view.ts';
import { asViewer, Viewer } from '#src/app/views/viewer.ts';
import { measureToolCall } from '#src/shared/lib/call-metrics.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { OperationError, type SchemaUpdatingError, ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Parses the absolute URL of an incoming request; the runtime only hands over valid URLs.
 */
const requireRequestUrl = (href: string) => {
  return Result.mapError(Url.fromString(href), () => {
    return ValidationError.make({
      message: 'Invalid request URL',
    });
  });
};

/**
 * Reports a defect through the application's error reporters, which log only its error type, and succeeds with
 * the message a caller sees instead of the defect's message or stack: an opaque failure with the report's request id.
 */
const reportedDefectMessage = (cause: Cause.Cause<never>) => {
  return Effect.map(reportDefect(cause), (requestId) => {
    return `Studio request failed (request id ${requestId})`;
  });
};

/**
 * Recovers from a program's defects by reporting them and failing with the given failure, so no MCP server path
 * ever logs a raw cause.
 */
const failingDefectsWith = <Reported>(failure: (message: string) => Reported) => {
  return <Value, Failure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.catchDefect(program, (defect) => {
      return Effect.flatMap(reportedDefectMessage(Cause.die(defect)), flow(failure, Effect.fail));
    });
  };
};

/**
 * Fails a caller's program that hit a defect with an opaque operation failure, reported like the HTTP routes report
 * theirs; the toolkit would otherwise log the raw cause before any middleware sees it.
 */
const reportingDefects = failingDefectsWith((message) => {
  return OperationError.make({
    message,
  });
});

/**
 * Rejects a tool call whose plumbing outside the tool's program hit a defect with a reported internal error, which
 * the MCP server answers without logging the raw cause.
 */
const rejectingDefects = failingDefectsWith((message) => {
  return McpSchema.InternalError.make({
    message,
  });
});

/**
 * Runs a Studio program for the request's signed-in user, as the viewer of the request's origin.
 */
interface RequestRunner {
  readonly provide: <Value, Failure>(effect: Effect.Effect<Value, Failure, StudioRequirements | Viewer>) => Effect.Effect<Value, AuthenticationError | Failure | OperationError | SchemaUpdatingError | ValidationError>;
}

/**
 * Who calls an MCP tool: a runner that executes Studio programs for the signed-in user of the request as the
 * viewer, on that request's storage and with links on its public origin. A program that hits a defect fails with an
 * opaque, reported operation failure.
 */
class McpCaller extends Context.Service<McpCaller, RequestRunner>()('@studio/site/app/mcp/mcp-caller/McpCaller') {}

/**
 * The failure of an MCP request whose URL cannot be parsed; the Workers runtime only hands over absolute URLs.
 */
const INVALID_REQUEST_URL = McpSchema.InvalidRequest.make({
  message: 'Invalid request URL',
});

/**
 * The caller of one HTTP request: its user's programs run as the viewer of the request's origin, on the request's
 * repositories and the application's Studio facade.
 */
const callerOf = Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest) {
  const url = yield* Effect.mapError(
    domain(() => {
      return requireRequestUrl(request.originalUrl);
    }),
    Function.constant(INVALID_REQUEST_URL),
  );

  const userData = yield* UserData;
  const studio = yield* StudioService;
  const secureRandom = yield* SecureRandom.SecureRandom;
  const services = Context.make(UserData, userData).pipe(Context.add(StudioService, studio), Context.add(SecureRandom.SecureRandom, secureRandom));

  return McpCaller.of({
    provide: (effect) => {
      const identity = domain(() => {
        return requireAuthenticatedUser(request.headers);
      });

      const program = Effect.flatMap(identity, (userId) => {
        return Effect.provideService(
          asViewer(effect),
          Viewer,
          Viewer.of({
            origin: url.origin,
            userId,
          }),
        );
      });

      return Effect.provideContext(reportingDefects(program), services);
    },
  });
});

/**
 * The caller of the running tool call. Every call reaches its tool through `callerMiddleware`; a tool reached any
 * other way is a wiring defect.
 */
const currentCaller = Effect.gen(function* () {
  const caller = yield* Effect.serviceOption(McpCaller);

  if (Option.isNone(caller)) {
    return yield* Effect.die('An MCP tool ran without the caller middleware');
  }

  return caller.value;
});

/**
 * Runs a Studio program as the caller of the current MCP request: the request's signed-in user, on the origin of the
 * request.
 */
export const asCaller = Effect.fnUntraced(function* <Value, Failure>(program: Effect.Effect<Value, Failure, StudioRequirements | Viewer>) {
  const caller = yield* currentCaller;

  return yield* caller.provide(program);
});

/**
 * Answers a tool call with the linked view of its query or command, run as the caller of the current MCP request
 * and linked on the caller's origin.
 */
export const respond = <Input, Value, View>(linked: LinkedView<Input, Value, View>, input: Input) => {
  return asCaller(view(linked, input));
};

/**
 * Runs one tool call as the caller of its HTTP request; a defect rejects the call as a reported internal error.
 */
const callAsRequester = Effect.fnUntraced(function* (call: Effect.Effect<McpServer.MiddlewareSuccess, McpSchema.McpErrorBase, McpCaller>) {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;
  const caller = yield* callerOf(httpServerRequest);

  return yield* Effect.provideService(call, McpCaller, caller);
}, rejectingDefects);

/**
 * Runs every tool call as the caller of its HTTP request, measured and logged as `studio_tool_call` and with the tool name on
 * its logs.
 */
export const callerMiddleware = McpServer.middleware<{
  readonly provides: McpCaller;
}>()(
  (call, options) => {
    return measureToolCall(options.target, callAsRequester(call)).pipe(
      Effect.annotateLogs({
        tool: options.target,
      }),
    );
  },
  {
    global: true,
  },
);
