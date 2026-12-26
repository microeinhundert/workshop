import { Cause, type Context, Effect, ErrorReporter, Function } from 'effect';
import { data, redirect } from 'react-router';

import type { RouteControl } from '#src/shared/model/route-failures.ts';

/**
 * What the handlers of a program run with: the services of the program that serves the routes, and the signal that
 * aborts once that program ends.
 */
export interface RouteHost<Services> {
  readonly closing: AbortSignal;
  readonly services: Context.Context<Services>;
}

/**
 * An answer without a body, which React Router hands to the nearest error boundary by its status.
 */
const refusal = (status: number) => {
  return data(null, {
    status,
  });
};

/**
 * Runs a handler for one request and gives React Router the promise it awaits. React Router takes a redirect and an
 * error by a rejection with its own values, so the control failures become those. A defect is reported, and the error
 * boundary receives a 500 that says nothing of its cause. The handler is interrupted when the visitor navigates away
 * (the request's signal) and when the program that serves the routes ends.
 */
export const runRoute = <Value, Services>(host: RouteHost<Services>, request: Request, handler: Effect.Effect<Value, RouteControl, Services>): Promise<Value> => {
  return handler.pipe(
    Effect.catchTags({
      RouteInputInvalid: Function.constant(Effect.fail(refusal(400))),
      RouteNotFound: Function.constant(Effect.fail(refusal(404))),
      RouteRedirect: ({ location }) => {
        return Effect.fail(redirect(location));
      },
    }),
    Effect.tapDefect((defect) => {
      return ErrorReporter.report(Cause.die(defect));
    }),
    Effect.catchDefect(Function.constant(Effect.fail(refusal(500)))),
    (effect) => {
      return Effect.runPromiseWith(host.services)(effect, {
        signal: AbortSignal.any([request.signal, host.closing]),
      });
    },
  );
};
