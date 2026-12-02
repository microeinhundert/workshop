import { isFlickrOn } from '@microeinhundert/studio-image-search/features/flickr/model/flickr-settings.ts';
import { Effect } from 'effect';
import { HttpRouter, HttpServerRequest } from 'effect/http';

import { requestUrl, requestViewer } from '#src/app/http/chatgpt-identity.ts';
import { runStudioProgram, type StudioProgram } from '#src/app/http/effect-boundary.ts';
import { BrowserAssets, type FrontendAssets } from '#src/app/http/frontend-assets.ts';
import { newNonce, withPagePolicy } from '#src/app/http/page-csp-policy.ts';
import { requestForm } from '#src/app/http/request-form.ts';
import { signInFirst } from '#src/app/http/sign-in-redirect.ts';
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
 * The answer of a signed-in user's request: the program built for it runs as the user, the route's parameters are
 * handed on as the URL holds them, a form action reads its form and an HTML document is protected by the page policy of
 * its nonce, which allows Flickr's image host while the Flickr adapter is on.
 */
const signedInAnswer = Effect.fnUntraced(function* (build: ProgramBuilder, viewer: Viewer['Service']) {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;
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
});

/**
 * The action answering a Studio request, logged under the route's pattern: a signed-in user gets the answer built for
 * the request; a request that is not signed in is answered before anything else is read, a person opening the URL
 * being sent through the platform's sign-in and back, and any other request getting its failure.
 */
export const userAction = (route: StudioEndpoint, build: ProgramBuilder) => {
  return runStudioProgram(
    route.route.path,
    requestViewer.pipe(
      Effect.matchEffect({
        onFailure: signInFirst,
        onSuccess: (viewer) => {
          return signedInAnswer(build, viewer);
        },
      }),
    ),
  );
};
