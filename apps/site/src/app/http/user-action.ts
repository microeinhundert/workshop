import type { GoodAuth } from 'remix/middleware/auth';
import { CspNonce } from 'remix/middleware/csp';
import type { RenderFunction } from 'remix/middleware/render';
import type { RoutePattern } from 'remix/route-pattern';

import { type EffectBoundary, runStudioProgram, type StudioProgram } from '#src/app/http/effect-boundary.ts';
import type { FrontendAssets } from '#src/app/http/frontend-assets.ts';
import type { PageRequest } from '#src/app/http/page-render.ts';
import type { Identifier } from '#src/shared/model/identifiers.ts';

/**
 * What the Studio actions need besides their request: the browser bundle and the request's Effect boundary.
 */
export interface FrontendOptions {
  readonly assets: FrontendAssets;
  readonly boundary: EffectBoundary;
}

/**
 * The parts of a signed-in user's request context the Studio actions read, with the parsed form of a form action.
 */
interface UserContext<Params> {
  readonly auth: GoodAuth<Identifier>;
  readonly formData?: FormData;
  readonly get: (key: typeof CspNonce) => string;
  readonly params: Params;
  readonly render: RenderFunction;
  readonly request: Request;
  readonly url: URL;
}

/**
 * Builds the program of one Studio action from its request and route parameters.
 */
type ProgramBuilder<Params> = (page: PageRequest, params: Params) => StudioProgram;

/**
 * The request a Studio action renders its page from: the browser bundle, the parsed form (empty without one), the CSP
 * nonce and the request's render function and URL.
 */
const pageRequest = <Params>(assets: FrontendAssets, context: UserContext<Params>): PageRequest => {
  return {
    assets,
    form: context.formData ?? new FormData(),
    nonce: context.get(CspNonce),
    render: context.render,
    request: context.request,
    url: context.url,
  };
};

/**
 * The action answering a signed-in user's request with the program built for it, logged under the route's pattern.
 * Its controller admits only signed-in users and parses the form of a form action.
 */
export const userAction = <Params>(
  options: FrontendOptions,
  route: {
    readonly pattern: RoutePattern;
  },
  build: ProgramBuilder<Params>,
) => {
  return (context: UserContext<Params>) => {
    const target = {
      request: context.request,
      route: route.pattern.source,
      viewer: {
        origin: context.url.origin,
        userId: context.auth.identity,
      },
    };

    return runStudioProgram(options.boundary, target, build(pageRequest(options.assets, context), context.params));
  };
};
