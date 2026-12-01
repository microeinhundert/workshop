import { isFlickrOn } from '@studio/image-search/features/flickr/model/flickr-settings.ts';
import { Effect } from 'effect';
import { HttpRouter, HttpServerRequest } from 'effect/http';

import { requestUrl, requestViewer } from '#src/app/http/chatgpt-identity.ts';
import { runStudioProgram, type StudioProgram } from '#src/app/http/effect-boundary.ts';
import { BrowserAssets, type FrontendAssets } from '#src/app/http/frontend-assets.ts';
import { newNonce, withPagePolicy } from '#src/app/http/page-csp-policy.ts';
import { requestForm } from '#src/app/http/request-form.ts';
import type { StudioEndpoint } from '#src/app/http/studio-route.ts';
import { asViewerInScope, Viewer } from '#src/app/views/viewer.ts';

/**
 * The request a page or form program answers: its URL, the CSP nonce of its document, the assets that document links
 * to, the request itself and the submitted form, which is empty for a page.
 */
export interface PageRequest {
  readonly assets: FrontendAssets;
  readonly form: FormData;
  readonly nonce: string;
  readonly request: HttpServerRequest.HttpServerRequest;
  readonly url: URL;
}

/**
 * The parameters the matched route captured, by name, as the text the URL holds.
 */
export type RouteParams = {
  readonly [Key in string]: string | undefined;
};

/**
 * Builds the program of one Studio action from its request and route parameters.
 */
type ProgramBuilder = (page: PageRequest, params: RouteParams) => StudioProgram;

/**
 * The action answering a signed-in user's request with the program built for it, logged under the route's pattern: the
 * user is the request's viewer, the route's parameters are handed on as the URL holds them, a form action reads its form
 * and an HTML document is protected by the page policy of its nonce, which allows Flickr's image host while the Flickr
 * adapter is on. A request that is not signed in is answered with its
 * failure before anything else is read.
 */
export const userAction = (route: StudioEndpoint, build: ProgramBuilder) => {
  return runStudioProgram(
    route.route.path,
    Effect.gen(function* () {
      const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;
      const viewer = yield* requestViewer;
      const browserAssets = yield* BrowserAssets;
      const url = yield* requestUrl;
      const params = yield* HttpRouter.params;
      const form = yield* requestForm(httpServerRequest);
      const nonce = yield* newNonce;
      const flickr = yield* isFlickrOn;

      const response = yield* build(
        {
          assets: browserAssets,
          form,
          nonce,
          request: httpServerRequest,
          url,
        },
        params,
      ).pipe(asViewerInScope, Effect.provideService(Viewer, viewer));

      return withPagePolicy(response, nonce, flickr);
    }),
  );
};
