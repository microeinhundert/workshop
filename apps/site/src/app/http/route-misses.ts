import { Array, Match, Option, pipe, Predicate, String } from 'effect';
import { FindMyWay, type HttpServerRequest, HttpServerResponse } from 'effect/http';

import { PLAIN_TEXT } from '#src/app/http/content-types.ts';
import { notFoundResponse } from '#src/app/http/error-responses.ts';
import { ROUTER_CONFIG, STUDIO_ROUTES } from '#src/app/http/studio-route.ts';
import type { RouteDescription, RoutePath } from '#src/shared/routes/route-pattern.ts';

/**
 * The methods a route may answer, in the order a 405 lists them.
 */
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

/**
 * The methods a route answers: `GET` routes answer `HEAD` too.
 */
const methodsOf = (route: RouteDescription) => {
  return Match.value(route.method).pipe(
    Match.when('GET', () => {
      return ['GET', 'HEAD'];
    }),
    Match.orElse((method) => {
      return [method];
    }),
  );
};

/**
 * The prefix a wildcard route's path stands for, which the router registers as `/` for `/*`.
 */
const prefixOrRoot = (prefix: string) => {
  if (String.isEmpty(prefix)) {
    return '/';
  }

  return prefix;
};

/**
 * The path a wildcard route serves besides its own, the bare prefix: `/assets` for `/assets/*` and `/` for `/*`; none
 * for a path that has no wildcard.
 */
const barePrefixOf = (path: RoutePath) => {
  return pipe(
    path,
    Option.liftPredicate(String.endsWith('/*')),
    Option.map(String.slice(0, -2)),
    Option.map(prefixOrRoot),
    Option.filter((prefix): prefix is RoutePath => {
      return pipe(prefix, String.startsWith('/'));
    }),
  );
};

/**
 * Registers a wildcard route's bare prefix for the route's methods, unless the prefix has a route of its own for the
 * method, as the router serves it.
 */
const registerBarePrefix = (router: FindMyWay.Router<true>, route: RouteDescription, path: RoutePath) => {
  Array.forEach(Option.toArray(barePrefixOf(path)), (prefix) => {
    Array.forEach(methodsOf(route), (method) => {
      if (Predicate.isUndefined(router.find(method, prefix))) {
        router.on(method, prefix, true);
      }
    });
  });
};

/**
 * Which methods the Studio's routes answer at a path, matched the way the router matches: `GET` routes answer `HEAD`
 * too, and a wildcard route answers at its bare prefix.
 */
const methodRouter = () => {
  const router = FindMyWay.make<true>(ROUTER_CONFIG);

  Array.forEach(STUDIO_ROUTES, (route) => {
    Array.forEach(route.paths, (path) => {
      router.on(methodsOf(route), path, true);
    });
  });

  Array.forEach(STUDIO_ROUTES, (route) => {
    Array.forEach(route.paths, (path) => {
      registerBarePrefix(router, route, path);
    });
  });

  return router;
};

/**
 * The methods the Studio's routes answer at each path.
 */
const ROUTES_BY_METHOD = methodRouter();

/**
 * The answer to a request no route matched: a 404 for a path the Worker does not serve, and for a path it serves with
 * other methods a 405 that lists them.
 */
export const routeMissResponse = (request: HttpServerRequest.HttpServerRequest) => {
  const allowed = Array.filter(METHODS, (method) => {
    return Predicate.isNotUndefined(ROUTES_BY_METHOD.find(method, request.url));
  });

  if (Array.isReadonlyArrayEmpty(allowed)) {
    return notFoundResponse();
  }

  return HttpServerResponse.text(`Method Not Allowed: ${request.method}`, {
    contentType: PLAIN_TEXT,
    headers: {
      allow: Array.join(allowed, ', '),
    },
    status: 405,
  });
};
