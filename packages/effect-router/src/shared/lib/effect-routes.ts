import { Cause, Effect, type Scope, type Stream } from 'effect';
import { createContext, createRequestHandler, isRouteErrorResponse, type RouterContext, RouterContextProvider, type ServerBuild } from 'react-router';

import { reportCrash } from '#src/shared/lib/report-crash.ts';
import { openRouteHost, type RouteHost, runRoute } from '#src/shared/lib/route-run.ts';
import { streamedAnswer } from '#src/shared/lib/route-stream.ts';
import type { RouteArgs } from '#src/shared/model/route-args.ts';
import type { RouteControl } from '#src/shared/model/route-failures.ts';
import type { RouteSchema } from '#src/shared/model/route-schema.ts';

/**
 * Where React Router carries the host of a request to the route that handles it.
 */
type HostContext<Services> = RouterContext<RouteHost<Services>>;

/**
 * Makes a loader or an action of a handler.
 */
const handlerOf = <Services>(hostContext: HostContext<Services>) => {
  return <Value>(handle: (args: RouteArgs) => Effect.Effect<Value, RouteControl, Services>) => {
    return (args: RouteArgs): Promise<Value> => {
      return runRoute(args.context.get(hostContext), args.request, () => {
        return handle(args);
      });
    };
  };
};

/**
 * Makes the loader of a live route of the stream it answers with.
 */
const liveOf = <Services>(hostContext: HostContext<Services>) => {
  return <Event extends RouteSchema>(event: Event, handle: (args: RouteArgs) => Stream.Stream<Event['Type'], never, Services>) => {
    const answerWith = streamedAnswer(event);

    return (args: RouteArgs): Promise<Response> => {
      const host = args.context.get(hostContext);

      return runRoute(host, args.request, () => {
        return answerWith(handle(args), host, args.request);
      });
    };
  };
};

/**
 * Makes one entry of a route's `middleware` of a handler.
 */
const middlewareOf = <Services>(hostContext: HostContext<Services>) => {
  return (handle: (args: RouteArgs, next: Effect.Effect<Response>) => Effect.Effect<Response, RouteControl, Services>) => {
    return (args: RouteArgs, next: () => Promise<Response>): Promise<Response> => {
      // React Router answers a route's failure with a response, so a rejection of the chain is a crash of its own.
      const rest = Effect.tryPromise({
        catch: Cause.die,
        try: next,
      }).pipe(Effect.catch(Effect.failCause));

      return runRoute(args.context.get(hostContext), args.request, () => {
        return handle(args, rest);
      });
    };
  };
};

/**
 * What React Router tells of an error it caught.
 */
type CaughtError = Parameters<NonNullable<ServerBuild['entry']['module']['handleError']>>;

/**
 * A server build whose errors that React Router caught by itself are reported, such as the crash of a component as its
 * page is rendered. An answer with an error status is none: whatever a handler ended with is reported where it ran.
 */
const withReportedErrors = <Services>(build: ServerBuild, host: RouteHost<Services>): ServerBuild => {
  /**
   * Reports an error no handler of the package ended with. One of a request whose visitor
   * has left, or of a program that ends, says only that its handler was interrupted.
   */
  const handleError = (...[error, { request }]: CaughtError) => {
    if (isRouteErrorResponse(error) || request.signal.aborted || host.closing.aborted) {
      return;
    }

    void host.run(reportCrash(Cause.die(error)));
  };

  return {
    ...build,
    entry: {
      ...build.entry,
      module: {
        handleError,
        ...build.entry.module,
      },
    },
  };
};

/**
 * Makes what answers requests with the routes of a server build.
 */
const requestHandlerOf = <Services>(hostContext: HostContext<Services>) => {
  return Effect.fnUntraced(function* (build: ServerBuild) {
    const host = yield* openRouteHost<Services>();
    const answer = createRequestHandler(withReportedErrors(build, host));

    return (request: Request): Promise<Response> => {
      const context = new RouterContextProvider();

      context.set(hostContext, host);

      return answer(request, context);
    };
  });
};

/**
 * What makes the routes of a program Effects.
 */
interface EffectRoutes<Services> {
  /**
   * A route's `loader` or `action`: an Effect of what React Router hands it.
   */
  readonly handler: <Value>(handle: (args: RouteArgs) => Effect.Effect<Value, RouteControl, Services>) => (args: RouteArgs) => Promise<Value>;
  /**
   * The `loader` of a live route, which has no component: it answers with the values of a stream as they come, each
   * written by the schema, for `useFollowed` of the client entry to read.
   */
  readonly live: <Event extends RouteSchema>(event: Event, handle: (args: RouteArgs) => Stream.Stream<Event['Type'], never, Services>) => (args: RouteArgs) => Promise<Response>;
  /**
   * One entry of a route's `middleware`: it answers the request itself, or
   * passes on what the rest of the chain answers, which it runs at most once.
   */
  readonly middleware: (handle: (args: RouteArgs, next: Effect.Effect<Response>) => Effect.Effect<Response, RouteControl, Services>) => (args: RouteArgs, next: () => Promise<Response>) => Promise<Response>;
  /**
   * Answers requests with the routes of a server build, run with the services of the
   * program that asks. Ask once, in the program's scope: when that closes, the handlers
   * and streams still running are interrupted before the program's services are released.
   */
  readonly requestHandler: (build: ServerBuild) => Effect.Effect<(request: Request) => Promise<Response>, never, Scope.Scope | Services>;
}

/**
 * What makes the routes of a program Effects, for a program whose services are `Services`: a handler that needs any
 * other is a type error. Make it once, in a module every route imports.
 */
export const effectRoutes = <Services>(): EffectRoutes<Services> => {
  const hostContext = createContext<RouteHost<Services>>();

  return {
    handler: handlerOf(hostContext),
    live: liveOf(hostContext),
    middleware: middlewareOf(hostContext),
    requestHandler: requestHandlerOf(hostContext),
  };
};
