import { Effect } from 'effect';
import { createElement, type RemixNode } from 'remix/component';
import { SuperHeaders, type SuperHeadersInit } from 'remix/headers';
import type { GoodAuth } from 'remix/middleware/auth';
import { CspNonce } from 'remix/middleware/csp';
import type { RenderFunction } from 'remix/middleware/render';
import { createRedirectResponse } from 'remix/response/redirect';
import type { RoutePattern } from 'remix/route-pattern';

import { bootHref, type FrontendAssets, stylesheetHref } from '@/app/http/browser-assets';
import { type EffectBoundary, runStudioProgram, type StudioProgram } from '@/app/http/effect-boundary';
import { type Identifier, requireGenerationRef } from '@/shared/model/identity';
import { StudioDocument } from '@/shared/ui/studio-document';
import type { ActivePage } from '@/shared/ui/studio-sidebar';

/**
 * What the Studio actions need besides their request: the browser bundle and the request's Effect boundary.
 */
export interface FrontendOptions {
  readonly assets: FrontendAssets;
  readonly boundary: EffectBoundary;
}

/**
 * The draft and request ids of a generation route.
 */
export interface RefParams {
  readonly draftId: string;
  readonly requestId: string;
}

/**
 * The request a page or form program answers: its URL, the renderer and CSP nonce of its document, the assets
 * that document links to and the submitted form, which is empty for a page.
 */
export interface PageRequest {
  readonly assets: FrontendAssets;
  readonly form: FormData;
  readonly nonce: string;
  readonly render: RenderFunction;
  readonly request: Request;
  readonly url: URL;
}

/**
 * What a page renders inside the shared Studio document, and the sidebar entry it belongs to.
 */
interface PageView {
  readonly active: ActivePage;
  readonly node: RemixNode;
  readonly status?: number;
  readonly title: string;
}

/**
 * The parts of a signed-in user's request context the Studio actions read.
 */
interface UserContext<Params> {
  readonly auth: GoodAuth<Identifier>;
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
 * Headers of every Studio page: private and uncached, because pages carry user data and a per-request nonce.
 */
const PAGE_HEADERS: SuperHeadersInit = { cacheControl: { noStore: true, private: true }, referrerPolicy: 'no-referrer', xContentTypeOptions: 'nosniff' };

/**
 * Validates the draft and request ids of a page route.
 */
export const refFrom = (params: RefParams) => {
  return Effect.fromResult(requireGenerationRef(params.draftId, params.requestId));
};

/**
 * Redirects a completed form submission so a reload does not submit it again.
 */
export const redirect = (location: string) => {
  return createRedirectResponse(location, { headers: new SuperHeaders({ cacheControl: { noStore: true, private: true } }), status: 303 });
};

/**
 * Streams a page inside the Studio document, which links the deployed stylesheet and boot script; hydrated components
 * load from the versioned Studio script.
 */
export const renderDocument = (page: PageRequest, view: PageView) => {
  const document = createElement(
    StudioDocument,
    {
      active: view.active,
      nonce: page.nonce,
      scriptHref: bootHref(page.assets),
      stylesheetHref: stylesheetHref(page.assets),
      title: view.title,
    },
    view.node,
  );

  return Effect.sync(() => {
    return page.render(document, { headers: new SuperHeaders(PAGE_HEADERS), status: view.status ?? 200 });
  });
};

/**
 * The action answering a signed-in user's request with the program built for it, logged under the route's pattern.
 * Its controller admits only signed-in users and parses the form of a form action.
 */
export const userAction = <Params>(options: FrontendOptions, route: { readonly pattern: RoutePattern }, build: ProgramBuilder<Params>) => {
  return (context: UserContext<Params> & { readonly formData?: FormData }) => {
    const page = { assets: options.assets, form: context.formData ?? new FormData(), nonce: context.get(CspNonce), render: context.render, request: context.request, url: context.url };
    const target = { request: context.request, route: route.pattern.source, viewer: { origin: context.url.origin, userId: context.auth.identity } };

    return runStudioProgram(options.boundary, target, build(page, context.params));
  };
};
