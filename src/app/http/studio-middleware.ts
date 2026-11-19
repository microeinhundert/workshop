import { Cause, Effect } from 'effect';
import { auth } from 'remix/middleware/auth';
import { cop } from 'remix/middleware/cop';
import { csp, type CspPolicyContext } from 'remix/middleware/csp';
import { render } from 'remix/middleware/render';
import { createMiddleware, type MiddlewareContext } from 'remix/router';

import { type FrontendAssets, studioScripts } from '@/app/http/browser-assets';
import { chatGptUserScheme } from '@/app/http/chatgpt-identity';
import { reportDefect } from '@/app/http/defect-response';
import type { EffectBoundary } from '@/app/http/effect-boundary';
import { ForbiddenError } from '@/app/http/errors';
import { requestLog } from '@/app/http/request-log';
import { failureResponse } from '@/app/http/responses';

/**
 * What the router-wide middleware needs: the browser bundle and the request's Effect boundary.
 */
export interface StudioMiddlewareOptions {
  readonly assets: FrontendAssets;
  readonly boundary: EffectBoundary;
}

/**
 * The page policy: only same-origin resources plus this request's nonce-tagged scripts and styles.
 */
const pagePolicy = ({ nonce }: CspPolicyContext) => {
  return {
    baseUri: ["'none'"],
    connectSrc: ["'self'"],
    defaultSrc: ["'none'"],
    formAction: ["'self'"],
    frameAncestors: ["'self'"],
    imgSrc: ["'self'"],
    scriptSrc: [`'nonce-${nonce}'`, "'self'"],
    styleSrc: [`'nonce-${nonce}'`],
    styleSrcAttr: ["'unsafe-inline'"],
  };
};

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
export type StudioContext = MiddlewareContext<ReturnType<typeof studioMiddleware>>;

declare module 'remix' {
  interface RouterTypes {
    context: StudioContext;
  }
}
