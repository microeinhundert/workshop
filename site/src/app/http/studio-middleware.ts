import { Cause, Effect } from 'effect';
import { auth } from 'remix/middleware/auth';
import { cop } from 'remix/middleware/cop';
import { csp } from 'remix/middleware/csp';
import { render } from 'remix/middleware/render';
import { createMiddleware, type MiddlewareContext } from 'remix/router';

import { studioScripts } from '@/app/http/asset-urls';
import { chatGptUserScheme } from '@/app/http/chatgpt-identity';
import { reportDefect } from '@/app/http/defect-reporting';
import type { EffectBoundary } from '@/app/http/effect-boundary';
import { failureResponse } from '@/app/http/error-responses';
import type { FrontendAssets } from '@/app/http/frontend-assets';
import { ForbiddenError } from '@/app/http/inbound-failures';
import { pagePolicy } from '@/app/http/page-csp-policy';
import { requestLog } from '@/app/http/request-log';

/**
 * What the router-wide middleware needs: the browser bundle and the request's Effect boundary.
 */
interface StudioMiddlewareOptions {
  readonly assets: FrontendAssets;
  readonly boundary: EffectBoundary;
}

/**
 * The middleware every request passes, in order: the request log, cross-origin protection for unsafe methods, the
 * page CSP with its request nonce, ChatGPT identity resolution and the component renderer, which reports a server
 * rendering failure as a defect of the request's render step.
 */
export const studioMiddleware = (options: StudioMiddlewareOptions) => {
  return createMiddleware(
    requestLog(options.boundary),
    cop({
      onDeny: () => {
        return failureResponse(ForbiddenError.make());
      },
    }),
    csp({ policy: pagePolicy }),
    auth({ schemes: [chatGptUserScheme] }),
    render({
      assets: studioScripts(options.assets),
      onError: (error) => {
        options.boundary.runSync(reportDefect(Cause.die(error)).pipe(Effect.asVoid, Effect.annotateLogs({ route: 'remix/render' })));
      },
    }),
  );
};

/**
 * The request context every Studio action receives from the router-wide middleware.
 */
type StudioContext = MiddlewareContext<ReturnType<typeof studioMiddleware>>;

declare module 'remix' {
  /**
   * Registers the Studio request context as the context type of every Remix route handler.
   */
  interface RouterTypes {
    context: StudioContext;
  }
}
