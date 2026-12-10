import { Effect, Function, type Scope } from 'effect';
import { HttpServerRequest, type HttpServerResponse } from 'effect/http';

import { defectResponse } from '#src/app/http/defect-reporting.ts';
import { errorResponse } from '#src/app/http/error-responses.ts';
import type { InboundFailure } from '#src/app/http/inbound-failures.ts';
import type { StudioRequirements } from '#src/app/lib/studio-requirements.ts';
import type { Viewer } from '#src/app/views/viewer.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * A program answering one request as the signed-in user's Studio, with the viewer it runs for and the request's scope,
 * which a streamed body holds open; its typed failures become error responses.
 */
export type StudioProgram = Effect.Effect<HttpServerResponse.HttpServerResponse, InboundFailure | StudioFailure, Scope.Scope | StudioRequirements | Viewer>;

/**
 * A program answering one request, which fails with typed failures that become error responses.
 */
type RouteProgram<Requirements> = Effect.Effect<HttpServerResponse.HttpServerResponse, InboundFailure | StudioFailure, HttpServerRequest.HttpServerRequest | Requirements>;

/**
 * Answers a program's typed failure with its error response, the one exhaustive mapping of failures to HTTP.
 */
const answerFailures = Effect.match({
  onFailure: errorResponse,
  onSuccess: Function.identity<HttpServerResponse.HttpServerResponse>,
});

/**
 * Runs a route's program in its own span with the method and route on its logs. Typed failures become their error
 * responses in one exhaustive place, defects an opaque 500 reported under a request id; interruption stays
 * interruption.
 */
const runRoute = Effect.fnUntraced(function* <Requirements>(span: string, route: string, program: RouteProgram<Requirements>) {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

  return yield* program.pipe(
    answerFailures,
    Effect.catchCause(defectResponse),
    Effect.annotateLogs({
      method: httpServerRequest.method,
      route,
    }),
    Effect.withLogSpan('request'),
    Effect.withSpan(span),
  );
});

/**
 * Runs a Studio route's program, which signs the request in and runs as its viewer.
 */
export const runStudioProgram = <Requirements>(route: string, program: RouteProgram<Requirements>) => {
  return runRoute('Studio.request', route, program);
};

/**
 * Runs an operator route's program, such as a schema migration, which runs without a signed-in viewer.
 */
export const runOperatorProgram = <Requirements>(route: string, program: RouteProgram<Requirements>) => {
  return runRoute('Studio.operatorRequest', route, program);
};
