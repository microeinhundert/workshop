import { Effect } from 'effect';
import { HttpServerRequest, type HttpServerResponse } from 'effect/http';

import { RequestTelemetry } from '#src/shared/lib/request-telemetry.ts';

/**
 * Runs the request under one root span, annotated with its method and response status only, with the request's
 * telemetry ({@link RequestTelemetry}) built into its scope. The telemetry drains when the scope closes, which is
 * after the response has been handed off and before the host hears of the request's end, so the export never delays
 * or fails the response.
 */
export const exportTelemetry = Effect.fnUntraced(function* <Failure, Requirements>(handler: Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, Requirements>) {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;
  const requestTelemetry = yield* RequestTelemetry;
  const telemetry = yield* requestTelemetry;

  return yield* handler.pipe(
    Effect.tap((response) => {
      return Effect.annotateCurrentSpan('http.response.status_code', response.status);
    }),
    Effect.withSpan('studio.request', {
      attributes: {
        'http.request.method': httpServerRequest.method,
      },
      kind: 'server',
      root: true,
    }),
    Effect.provideContext(telemetry),
  );
});
