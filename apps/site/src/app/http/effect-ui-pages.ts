import { Router } from '@effect/ui';
import { HtmlServer } from '@effect/ui/html';
import { Array, Context, Duration, Effect, Function, Layer, Option, String } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { hydrateHref, stylesheetHref } from '#src/app/http/asset-urls.ts';
import { notFoundResponse } from '#src/app/http/error-responses.ts';
import type { FrontendAssets } from '#src/app/http/frontend-assets.ts';
import { UserData, type UserPorts } from '#src/app/lib/user-data.ts';
import { inProcessRpcClient } from '#src/app/rpc/in-process-rpc-client.ts';
import { StudioApp } from '#src/app/ui/studio-app.ts';
import { StudioRoute } from '#src/app/ui/studio-route.ts';
import { studioSsrDocument, type StudioSsrDocumentAssets } from '#src/app/ui/studio-ssr-document.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * A Studio page an Effect UI page can render in place of its Remix page.
 */
export type EffectUiPage = 'groups';

/**
 * The pages the server renders with Effect UI instead of Remix: none by default, so every page keeps its Remix
 * render until its Effect UI page is switched on here.
 */
export class EffectUiPages extends Context.Reference<readonly EffectUiPage[]>('@studio/site/app/http/effect-ui-pages/EffectUiPages', {
  defaultValue: () => {
    return [];
  },
}) {}

/**
 * Whether the server renders the given page with Effect UI.
 */
export const rendersWithEffectUi = Effect.fnUntraced(function* (name: EffectUiPage) {
  const pages = yield* EffectUiPages;

  return Array.contains(pages, name);
});

/**
 * The user data of a request that already runs as its viewer: opening it answers the repositories the request opened,
 * so the RPC handlers a server render calls in process reuse them instead of opening the viewer's storage again.
 */
const openedUserData = Layer.effect(
  UserData,
  Effect.map(Effect.context<UserPorts>(), (ports) => {
    return UserData.of({
      open: () => {
        return Effect.succeed(ports);
      },
    });
  }),
);

/**
 * How long a server render waits for its Layers and queries before it ships their loading state for the client to
 * fetch: Effect UI's default.
 */
const RENDER_BUDGET = Duration.millis(500);

/**
 * The 400 message of a URL whose search does not decode, the one its Remix page answers with.
 */
const invalidSearchMessage = (route: typeof StudioRoute.Type) => {
  return StudioRoute.match(route, {
    Connection: Function.constant('Invalid connection query'),
    Group: Function.constant('Invalid group query'),
    Groups: Function.constant('Invalid groups query'),
    Home: Function.constant('Invalid library query'),
    Library: Function.constant('Invalid library query'),
    NotFound: Function.constant('Invalid page query'),
    Result: Function.constant('Invalid result query'),
  });
};

/**
 * What an Effect UI page renders from its request: the URL, the request's CSP nonce and the deployed assets its
 * document links. A Remix page request carries them, so the Remix pages controller hands its request on unchanged.
 */
export interface EffectUiPageRequest {
  readonly assets: FrontendAssets;
  readonly nonce: string;
  readonly url: URL;
}

/**
 * The headers of an Effect UI page, those of every Remix page: private and uncached, because a page carries user data
 * and a per-request nonce, with the referrer withheld and the content type not sniffed.
 */
const PAGE_HEADERS = {
  'cache-control': 'private, no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
};

/**
 * The content type of an Effect UI page, that of every Remix page.
 */
const PAGE_CONTENT_TYPE = 'text/html; charset=UTF-8';

/**
 * The answer the Remix pages give a URL before any page renders, if they give one: the Worker's 404 for a URL no page
 * route matches exactly, which includes one Effect UI would redirect to its printed form, such as a trailing slash,
 * and the validation error of the route when the URL's search names a value it cannot decode, where Effect UI would
 * redirect to the URL without it.
 */
export const routeAnswer = Effect.fnUntraced(function* (url: string) {
  const resolution = StudioRoute.resolve(url);

  if (Option.isNone(resolution) || resolution.value.notFound || resolution.value.redirected) {
    return Option.some(notFoundResponse());
  }

  if (Array.isReadonlyArrayNonEmpty(resolution.value.invalid)) {
    return yield* ValidationError.make({
      message: invalidSearchMessage(resolution.value.route),
    });
  }

  return Option.none<Response>();
});

/**
 * The response of a page Effect UI rendered: the Studio document around it with the Remix pages' headers and a 200.
 * A render whose root never initialised has no page to show, so it ends as a defect, which the Studio answers with
 * the opaque 500 a failing Remix page gets.
 */
export const effectUiPageResponse = Effect.fnUntraced(function* (assets: StudioSsrDocumentAssets, rendered: HtmlServer.Rendered<unknown>) {
  if (rendered.model === undefined) {
    return yield* Effect.die('An Effect UI page rendered without its root');
  }

  return HttpServerResponse.toWeb(
    HttpServerResponse.text(studioSsrDocument(assets, rendered), {
      contentType: PAGE_CONTENT_TYPE,
      headers: PAGE_HEADERS,
      status: 200,
    }),
  );
});

/**
 * Renders the requested URL with the Effect UI Studio app inside the Studio document, as the request's viewer: the
 * route comes from the URL through a Router fixed at it, and the queries answer through the Studio RPC handlers in the
 * same request. A URL the Remix pages answer before rendering gets their answer (see `routeAnswer`); every other gets
 * `effectUiPageResponse`. The CSP stays the page middleware's, whose nonce the document's stylesheet and module script
 * carry.
 */
export const renderEffectUiPage = Effect.fnUntraced(function* (page: EffectUiPageRequest) {
  const url = String.concat(page.url.pathname, page.url.search);
  const answer = yield* routeAnswer(url);

  if (Option.isSome(answer)) {
    return answer.value;
  }

  const rendered = yield* HtmlServer.renderToHtml(StudioApp, Router.props(StudioRoute), {
    budget: RENDER_BUDGET,
  }).pipe(
    Effect.provide([
      Router.static({
        routes: StudioRoute,
        url,
      }),
      inProcessRpcClient.pipe(Layer.provide(openedUserData)),
    ]),
  );

  return yield* effectUiPageResponse(
    {
      nonce: page.nonce,
      scriptHref: hydrateHref(page.assets),
      stylesheetHref: stylesheetHref(page.assets),
    },
    rendered,
  );
});
