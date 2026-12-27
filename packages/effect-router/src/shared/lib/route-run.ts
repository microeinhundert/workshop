import { Cause, Effect, FiberSet, Function, type Scope } from 'effect';
import { data, redirect } from 'react-router';

import { reportCrash } from '#src/shared/lib/report-crash.ts';
import type { RouteControl } from '#src/shared/model/route-failures.ts';

/**
 * What the routes of a program run in: it belongs to the scope of the program that serves them, which closes only once
 * everything that runs here has ended.
 */
export interface RouteHost<Services> {
  /**
   * Aborts when the program ends, before `fibers` is waited for.
   */
  readonly closing: AbortSignal;
  /**
   * What the program waits for before its services are released.
   */
  readonly fibers: FiberSet.FiberSet;
  /**
   * Runs an effect in `fibers` with the services of the program.
   */
  readonly run: <Value, Failure>(effect: Effect.Effect<Value, Failure, Services>, options?: Effect.RunOptions) => Promise<Value>;
}

/**
 * Opens the host of a program's routes in the program's scope.
 */
export const openRouteHost = Effect.fnUntraced(function* <Services>(): Effect.fn.Return<RouteHost<Services>, never, Scope.Scope | Services> {
  const fibers = yield* FiberSet.make();
  const run = yield* FiberSet.runtimePromise(fibers)<Services>();
  // A scope releases the last thing it acquired first: the signal has to abort before the fibers are waited for.
  const closing = yield* Effect.abortSignal;

  return {
    closing,
    fibers,
    run,
  };
});

/**
 * An answer without a body, which React Router hands to the nearest error boundary by its status.
 */
const refusal = (status: number) => {
  return data(null, {
    status,
  });
};

/**
 * Turns what a handler ends with into what React Router takes: it learns of a redirect and of an error by a rejection
 * with its own values. A crash is reported whole, and refused with a 500 that says nothing of its cause.
 */
const translated = <Value, Services>(handled: Effect.Effect<Value, RouteControl, Services>) => {
  return handled.pipe(
    // These pass over a failure beside a crash, such as one whose finalizer crashed: the crash is the answer then.
    Effect.catchTags({
      RouteInputInvalid: Function.constant(Effect.fail(refusal(400))),
      RouteNotFound: Function.constant(Effect.fail(refusal(404))),
      RouteRedirect: ({ location }) => {
        return Effect.fail(redirect(location));
      },
    }),
    // Last, since `redirect` too throws for an address no header can hold.
    Effect.tapCauseIf(Cause.hasDies, reportCrash),
    Effect.catchDefect(Function.constant(Effect.fail(refusal(500)))),
  );
};

/**
 * Runs a handler for one request and gives React Router the promise it awaits. The handler is made and interrupted
 * inside the translation, which itself is never interrupted: whatever the handler throws, and whatever its finalizers
 * raise once the visitor left or the program ends, is reported and translated.
 */
export const runRoute = <Value, Services>(host: RouteHost<Services>, request: Request, handle: () => Effect.Effect<Value, RouteControl, Services>): Promise<Value> => {
  const handled = Effect.interruptible(Effect.suspend(handle));

  // A fiber runs until it first waits before the set knows it, and a handler may end the program in its first step, so
  // it yields once to be waited for by then.
  return host.run(Effect.andThen(Effect.yieldNow, translated(handled)), {
    signal: request.signal,
    uninterruptible: true,
  });
};
