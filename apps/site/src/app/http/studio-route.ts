import { Array, type Effect, Record } from 'effect';
import { FindMyWay, HttpRouter, type HttpServerResponse } from 'effect/http';

import type { RouteDescription } from '#src/shared/routes/route-pattern.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The longest URL the platform hands over: a path variable is never cut short by the router's own limit.
 */
const MAX_URL_LENGTH = 16_384;

/**
 * How the router matches a path: exactly as the Studio's routes name it, with case, trailing slashes and repeated
 * slashes meaning something, and every variable a whole segment.
 */
export const ROUTER_CONFIG = {
  ...FindMyWay.strictConfig,
  maxParamLength: MAX_URL_LENGTH,
};

/**
 * Every route of the Studio, as the router registers them.
 */
export const STUDIO_ROUTES = Array.flatMap(Record.values(studioRoutes), (group): readonly RouteDescription[] => {
  const routes: Readonly<Record<string, RouteDescription>> = group;

  return Record.values(routes);
});

/**
 * Registers a route's handler on the router, under each path the route is registered with, answering the route's method
 * (`GET` routes answer `HEAD` as well).
 */
export const studioRoute = <Failure, Requirements>(route: RouteDescription, handler: Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, Requirements>) => {
  const routes = Array.map(route.paths, (path) => {
    return HttpRouter.route(route.method, path, handler);
  });

  return HttpRouter.addAll(routes);
};
