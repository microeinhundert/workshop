import { Array, Predicate } from 'effect';
import { FindMyWay, type HttpServerRequest, HttpServerResponse } from 'effect/http';

import { PLAIN_TEXT } from '#src/app/http/content-types.ts';
import { notFoundResponse } from '#src/app/http/error-responses.ts';
import { ROUTER_CONFIG, STUDIO_ROUTES } from '#src/app/http/studio-route.ts';

/**
 * The methods a route may answer, in the order a 405 lists them.
 */
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

/**
 * Which methods the Studio's routes answer at a path, matched the way the router matches: `GET` routes answer `HEAD`
 * too.
 */
const methodRouter = () => {
  const router = FindMyWay.make<true>(ROUTER_CONFIG);

  Array.forEach(STUDIO_ROUTES, (route) => {
    Array.forEach(route.paths, (path) => {
      if (route.method === 'GET') {
        router.on(['GET', 'HEAD'], path, true);
      } else {
        router.on(route.method, path, true);
      }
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
