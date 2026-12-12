import { Cause, Effect, Match } from 'effect';
import { HttpRouter, type HttpServerError, HttpServerRequest, HttpServerRespondable, type HttpServerResponse } from 'effect/http';

import { protectFromCrossOrigin } from '#src/app/http/cross-origin-protection.ts';
import { defectResponse } from '#src/app/http/defect-reporting.ts';
import { reportRequestEnd } from '#src/app/http/request-end.ts';
import { logRequest } from '#src/app/http/request-log.ts';
import { routeMissResponse } from '#src/app/http/route-misses.ts';
import { exportTelemetry } from '#src/app/http/telemetry-export.ts';

/**
 * Answers the router's own failure: a request no route matched is a 404 or a 405, any other failure of reading a
 * request the response its error stands for.
 */
const answerServerError = (error: HttpServerError.HttpServerError) => {
  return Match.value(error.reason).pipe(
    Match.tag('RouteNotFound', () => {
      return Effect.succeed(routeMissResponse(error.request));
    }),
    Match.orElse(() => {
      return HttpServerRespondable.toResponse(error);
    }),
  );
};

/**
 * Reports a defect that no route's program caught, such as one of the middleware itself, and answers with the opaque,
 * correlated 500 instead of a rejected Worker response.
 */
const reportDefects = Effect.fnUntraced(function* <Failure, Requirements>(handler: Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, Requirements>) {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

  return yield* handler.pipe(
    Effect.catchDefect((defect) => {
      return defectResponse(Cause.die(defect)).pipe(
        Effect.annotateLogs({
          method: httpServerRequest.method,
          route: 'router',
        }),
      );
    }),
  );
});

/**
 * The middleware every request passes, outermost first: the report of the request's end to the host, the export of the
 * request's telemetry, which drains before that report and sees everything below it, the request log,
 * the defect report, cross-origin protection for unsafe methods and the answer to a request no route matched. Pages are
 * protected by their own CSP, which names the nonce of the document, and the routes that need a signed-in user resolve
 * it themselves.
 */
export const studioMiddleware = HttpRouter.middleware<{
  readonly handles: HttpServerError.HttpServerError;
}>()(
  (handler) => {
    return handler.pipe(Effect.catchTag('HttpServerError', answerServerError), protectFromCrossOrigin, reportDefects, logRequest, exportTelemetry, reportRequestEnd);
  },
  {
    global: true,
  },
);
