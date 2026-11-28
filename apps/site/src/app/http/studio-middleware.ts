import { type Auth, auth, type AuthState } from 'remix/middleware/auth';
import { cop } from 'remix/middleware/cop';
import { csp, type CspNonce } from 'remix/middleware/csp';
import type { Logger, LoggerFunction } from 'remix/middleware/logger';
import { createMiddleware, type Middleware, type MiddlewareContext } from 'remix/router';

import { chatGptUserScheme } from '#src/app/http/chatgpt-identity.ts';
import type { EffectBoundary } from '#src/app/http/effect-boundary.ts';
import { failureResponse } from '#src/app/http/error-responses.ts';
import { ForbiddenError } from '#src/app/http/inbound-failures.ts';
import { pagePolicy } from '#src/app/http/page-csp-policy.ts';
import { requestLog } from '#src/app/http/request-log.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';

/**
 * What the router-wide middleware needs: the request's Effect boundary.
 */
interface StudioMiddlewareOptions {
  readonly boundary: EffectBoundary;
}

/**
 * The router-wide middleware chain, entry by entry with what it adds to the request context: the request logger,
 * cross-origin protection (nothing), the CSP nonce and the ChatGPT user's auth state.
 */
type StudioMiddleware = readonly [
  Middleware<{
    readonly key: typeof Logger;
    readonly property: 'logger';
    readonly value: LoggerFunction;
  }>,
  Middleware,
  Middleware<{
    readonly key: typeof CspNonce;
    readonly value: string;
  }>,
  Middleware<{
    readonly key: typeof Auth;
    readonly property: 'auth';
    readonly value: AuthState<UserId>;
  }>,
];

/**
 * The middleware every request passes, in order: the request log, cross-origin protection for unsafe methods, the
 * page CSP with its request nonce and ChatGPT identity resolution.
 */
export const studioMiddleware = (options: StudioMiddlewareOptions): StudioMiddleware => {
  return createMiddleware(
    requestLog(options.boundary),
    cop({
      onDeny: () => {
        return failureResponse(ForbiddenError.make());
      },
    }),
    csp({
      policy: pagePolicy,
    }),
    auth({
      schemes: [chatGptUserScheme],
    }),
  );
};

/**
 * The request context every Studio action receives from the router-wide middleware.
 */
type StudioContext = MiddlewareContext<StudioMiddleware>;

declare module 'remix' {
  /**
   * Registers the Studio request context as the context type of every Remix route handler.
   */
  interface RouterTypes {
    context: StudioContext;
  }
}
