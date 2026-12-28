import { Predicate } from 'effect';
import type { Middleware } from 'storybook/internal/types';

/**
 * HTTP's answer to a request the server understands and does not carry out.
 */
const FORBIDDEN = 403;

/**
 * Refuses a request that a web page sends. A browser names the page's origin in each request that could do anything,
 * and a program such as an agent's names none. Storybook itself refuses only pages from elsewhere, and lets in every
 * page of this machine, which any program a person tries out may serve.
 */
export const refusePages: Middleware = (request, response, next) => {
  if (Predicate.isUndefined(request.headers.origin)) {
    return next();
  }

  response
    .writeHead(FORBIDDEN, {
      'Content-Type': 'text/plain',
    })
    .end('No web page may ask this server.');
};
