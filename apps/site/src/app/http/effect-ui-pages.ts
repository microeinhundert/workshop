import { Router } from '@effect/ui';
import { HtmlServer } from '@effect/ui/html';
import { Array, Context, Duration, Effect, Function, Layer, Option, String } from 'effect';
import { SuperHeaders } from 'remix/headers';
import { createHtmlResponse } from 'remix/response/html';

import { bootHref, stylesheetHref } from '#src/app/http/asset-urls.ts';
import { PAGE_HEADERS, type PageRequest } from '#src/app/http/page-render.ts';
import { UserData, type UserPorts } from '#src/app/lib/user-data.ts';
import { inProcessRpcClient } from '#src/app/rpc/in-process-rpc-client.ts';
import { StudioApp } from '#src/app/ui/studio-app.ts';
import { StudioRoute } from '#src/app/ui/studio-route.ts';
import { studioSsrDocument } from '#src/app/ui/studio-ssr-document.ts';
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
 * Fails with the Remix pages' validation error when the URL's search names a value its route cannot decode, where
 * Effect UI would redirect to the URL without it: the Studio answers such a URL with a 400.
 */
const requireValidSearch = Effect.fnUntraced(function* (url: string) {
  const resolution = StudioRoute.resolve(url);

  if (Option.isSome(resolution) && Array.isReadonlyArrayNonEmpty(resolution.value.invalid)) {
    return yield* ValidationError.make({
      message: invalidSearchMessage(resolution.value.route),
    });
  }

  return yield* Effect.void;
});

/**
 * Renders the requested URL with the Effect UI Studio app inside the Studio document, as the request's viewer: the
 * route comes from the URL through a Router fixed at it, the queries answer through the Studio RPC handlers in the
 * same request, and the response carries the Remix pages' 400 for a search that does not decode, otherwise the Studio page headers and a 200. The CSP stays the page
 * middleware's, whose nonce the document's stylesheet, state and module script carry.
 */
export const renderEffectUiPage = Effect.fnUntraced(function* (page: PageRequest) {
  const url = String.concat(page.url.pathname, page.url.search);
  yield* requireValidSearch(url);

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

  const document = studioSsrDocument(
    {
      nonce: page.nonce,
      scriptHref: bootHref(page.assets),
      stylesheetHref: stylesheetHref(page.assets),
    },
    rendered,
  );

  return createHtmlResponse(document, {
    headers: new SuperHeaders(PAGE_HEADERS),
    status: 200,
  });
});
