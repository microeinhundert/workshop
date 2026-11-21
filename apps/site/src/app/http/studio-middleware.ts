import { Cause, Effect } from 'effect';
import { type Auth, auth, type AuthState } from 'remix/middleware/auth';
import { cop } from 'remix/middleware/cop';
import { csp, type CspNonce } from 'remix/middleware/csp';
import type { Logger, LoggerFunction } from 'remix/middleware/logger';
import { render, type Renderer, type RenderFunction } from 'remix/middleware/render';
import { createMiddleware, type Middleware, type MiddlewareContext } from 'remix/router';

import { studioScripts } from '#src/app/http/asset-urls.ts';
import { chatGptUserScheme } from '#src/app/http/chatgpt-identity.ts';
import { reportDefect } from '#src/app/http/defect-reporting.ts';
import type { EffectBoundary } from '#src/app/http/effect-boundary.ts';
import { failureResponse } from '#src/app/http/error-responses.ts';
import type { FrontendAssets } from '#src/app/http/frontend-assets.ts';
import { ForbiddenError } from '#src/app/http/inbound-failures.ts';
import { pagePolicy } from '#src/app/http/page-csp-policy.ts';
import { requestLog } from '#src/app/http/request-log.ts';
import type { Identifier } from '#src/shared/model/identifiers.ts';

/**
 * What the router-wide middleware needs: the browser bundle and the request's Effect boundary.
 */
interface StudioMiddlewareOptions {
  readonly assets: FrontendAssets;
  readonly boundary: EffectBoundary;
}

/**
 * The router-wide middleware chain, entry by entry with what it adds to the request context: the request logger,
 * cross-origin protection (nothing), the CSP nonce, the ChatGPT user's auth state and the component renderer.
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
    readonly value: AuthState<Identifier>;
  }>,
  Middleware<{
    readonly key: typeof Renderer;
    readonly property: 'render';
    readonly value: RenderFunction;
  }>,
];

/**
 * The middleware every request passes, in order: the request log, cross-origin protection for unsafe methods, the
 * page CSP with its request nonce, ChatGPT identity resolution and the component renderer, which reports a server
 * rendering failure as a defect of the request's render step.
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
    render({
      assets: studioScripts(options.assets),
      onError: (error) => {
        options.boundary.runSync(
          reportDefect(Cause.die(error)).pipe(
            Effect.asVoid,
            Effect.annotateLogs({
              route: 'remix/render',
            }),
          ),
        );
      },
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
