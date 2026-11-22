import { Cause, Effect, Function } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { defectResponse } from '#src/app/http/defect-reporting.ts';
import { failureResponse } from '#src/app/http/error-responses.ts';
import type { InboundFailure } from '#src/app/http/inbound-failures.ts';
import type { RequestServices, StudioRequirements } from '#src/app/lib/studio-requirements.ts';
import { asViewer, Viewer } from '#src/app/views/viewer.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * How Remix handlers reach the application runtime: both runners provide the services of the current request
 * (its storage and configuration); `run` stops when the request's signal aborts.
 */
export interface EffectBoundary {
  readonly run: (program: Effect.Effect<Response, never, RequestServices>, signal: AbortSignal) => Promise<Response>;
  readonly runSync: (effect: Effect.Effect<void, never, RequestServices>) => void;
}

/**
 * A program answering one request with the signed-in user's Studio, as the request's viewer; its typed failures
 * become error responses.
 */
export type StudioProgram = Effect.Effect<Response, InboundFailure | StudioFailure, StudioRequirements | Viewer>;

/**
 * The request a Studio program answers: the native request, the route pattern its logs name and the viewer it runs
 * for, the signed-in user on the request's origin.
 */
interface ProgramRequest {
  readonly request: Request;
  readonly route: string;
  readonly viewer: Viewer['Service'];
}

/**
 * Reports an unexpected failure and answers with the opaque, correlated 500; interruption stays interruption.
 */
const defectWebResponse = (cause: Cause.Cause<unknown>) => {
  return Effect.map(defectResponse(cause), HttpServerResponse.toWeb);
};

/**
 * Answers a program's typed failure with its error response, the one exhaustive mapping of failures to HTTP.
 */
const answerFailures = Effect.match({
  onFailure: failureResponse,
  onSuccess: Function.identity<Response>,
});

/**
 * Runs a Studio program as the request's viewer at the Remix boundary, in its own span with the method and route on
 * its logs. Typed failures become their error responses in one exhaustive place, defects an opaque 500.
 */
export const runStudioProgram = (boundary: EffectBoundary, target: ProgramRequest, program: StudioProgram) => {
  const answer = asViewer(program).pipe(
    Effect.provideService(Viewer, target.viewer),
    answerFailures,
    Effect.catchCause(defectWebResponse),
    Effect.annotateLogs({
      method: target.request.method,
      route: target.route,
    }),
    Effect.withLogSpan('request'),
    Effect.withSpan('Studio.request'),
  );

  return boundary.run(answer, target.request.signal);
};

/**
 * A program an operator runs without a signed-in viewer, such as a schema migration, answering one response.
 */
export type OperatorProgram = Effect.Effect<Response, InboundFailure | StudioFailure, RequestServices>;

/**
 * The request an operator program answers: the native request and the route pattern its logs name.
 */
type OperatorRequest = Omit<ProgramRequest, 'viewer'>;

/**
 * Runs an operator program at the Remix boundary, in its own span with the method and route on its logs. Typed
 * failures become their error responses, defects an opaque 500, as for Studio programs.
 */
export const runOperatorProgram = (boundary: EffectBoundary, { request, route }: OperatorRequest, program: OperatorProgram) => {
  const answer = program.pipe(
    answerFailures,
    Effect.catchCause(defectWebResponse),
    Effect.annotateLogs({
      method: request.method,
      route,
    }),
    Effect.withLogSpan('request'),
    Effect.withSpan('Studio.operatorRequest'),
  );

  return boundary.run(answer, request.signal);
};

/**
 * Answers a request through the router; an error thrown by middleware or rendering setup is a defect of the request
 * and becomes the reported, opaque 500 instead of a rejected Worker response.
 */
export const answerSafely = (boundary: EffectBoundary, request: Request, answer: (request: Request) => Promise<Response>) => {
  const response = Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return answer(request);
    },
  }).pipe(
    Effect.catch(defectWebResponse),
    Effect.annotateLogs({
      method: request.method,
      route: 'router',
    }),
  );

  return boundary.run(response, request.signal);
};
