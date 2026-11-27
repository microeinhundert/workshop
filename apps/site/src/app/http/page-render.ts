import { Effect } from 'effect';
import { createElement, type RemixNode } from 'remix/component';
import { SuperHeaders, type SuperHeadersInit } from 'remix/headers';
import type { RenderFunction } from 'remix/middleware/render';

import { bootHref, stylesheetHref } from '#src/app/http/asset-urls.ts';
import { PRIVATE_UNCACHED } from '#src/app/http/cache-policies.ts';
import type { FrontendAssets } from '#src/app/http/frontend-assets.ts';
import type { ActivePage } from '#src/shared/ui/studio-dock/studio-dock.tsx';
import { StudioDocument } from '#src/shared/ui/studio-document.tsx';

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
 * What a page renders inside the shared Studio document, and the dock entry it belongs to.
 */
interface PageView {
  readonly active: ActivePage;
  readonly node: RemixNode;
  readonly status?: number;
  readonly title: string;
}

/**
 * Headers of every Studio page: private and uncached, because pages carry user data and a per-request nonce.
 */
export const PAGE_HEADERS: SuperHeadersInit = {
  cacheControl: PRIVATE_UNCACHED,
  referrerPolicy: 'no-referrer',
  xContentTypeOptions: 'nosniff',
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
    return page.render(document, {
      headers: new SuperHeaders(PAGE_HEADERS),
      status: view.status ?? 200,
    });
  });
};
