import { type Cause, Effect, Result } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { defectResponse } from '@/app/http/defect-response';
import type { InboundFailure } from '@/app/http/errors';
import { failureResponse } from '@/app/http/responses';
import { asUser, type RequestServices, type StudioRequirements } from '@/app/studio-service';
import type { StudioFailure } from '@/shared/model/errors';
import type { Identifier } from '@/shared/model/identity';

/**
 * How Remix handlers reach the application runtime: both runners provide the services of the current request
 * (its storage and configuration); `run` stops when the request's signal aborts.
 */
export interface EffectBoundary {
  readonly run: (program: Effect.Effect<Response, never, RequestServices>, signal: AbortSignal) => Promise<Response>;
  readonly runSync: (effect: Effect.Effect<void, never, RequestServices>) => void;
}

/**
 * A program answering one request with the signed-in user's Studio; its typed failures become error responses.
 */
export type StudioProgram = Effect.Effect<Response, InboundFailure | StudioFailure, StudioRequirements>;

/**
 * The request a Studio program answers: the native request, the route pattern its logs name and the signed-in user.
 */
export interface ProgramRequest {
  readonly request: Request;
  readonly route: string;
  readonly userId: Identifier;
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
const answerFailures = Effect.fnUntraced(function* (program: Effect.Effect<Response, InboundFailure | StudioFailure, RequestServices>) {
  const outcome = yield* Effect.result(program);

  if (Result.isFailure(outcome)) {
    return failureResponse(outcome.failure);
  }

  return outcome.success;
});

/**
 * Runs a Studio program for the signed-in user at the Remix boundary, in its own span with the method and route on
 * its logs. Typed failures become their error responses in one exhaustive place, defects an opaque 500.
 */
export const runStudioProgram = (boundary: EffectBoundary, target: ProgramRequest, program: StudioProgram) => {
  const answer = answerFailures(asUser(target.userId, program)).pipe(
    Effect.catchCause(defectWebResponse),
    Effect.annotateLogs({ method: target.request.method, route: target.route }),
    Effect.withLogSpan('request'),
    Effect.withSpan('Studio.request'),
  );

  return boundary.run(answer, target.request.signal);
};

/**
 * Answers a request through the router; an error thrown by middleware or rendering setup becomes the reported,
 * opaque 500 instead of a rejected Worker response.
 */
export const answerSafely = (boundary: EffectBoundary, request: Request, answer: (request: Request) => Promise<Response>) => {
  const response = Effect.promise(() => {
    return answer(request);
  }).pipe(Effect.catchCause(defectWebResponse), Effect.annotateLogs({ method: request.method, route: 'router' }));

  return boundary.run(response, request.signal);
};
