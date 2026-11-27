import { Router } from '@effect/ui';
import { HtmlServer } from '@effect/ui/html';
import { Array, Context, Duration, Effect, Layer, String } from 'effect';
import { SuperHeaders } from 'remix/headers';
import { createHtmlResponse } from 'remix/response/html';

import { bootHref, stylesheetHref } from '#src/app/http/asset-urls.ts';
import { PAGE_HEADERS, type PageRequest } from '#src/app/http/page-render.ts';
import { UserData, type UserPorts } from '#src/app/lib/user-data.ts';
import { inProcessRpcClient } from '#src/app/rpc/in-process-rpc-client.ts';
import { StudioApp } from '#src/app/ui/studio-app.ts';
import { StudioRoute } from '#src/app/ui/studio-route.ts';
import { studioSsrDocument } from '#src/app/ui/studio-ssr-document.ts';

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
 * Renders the requested URL with the Effect UI Studio app inside the Studio document, as the request's viewer: the
 * route comes from the URL through a Router fixed at it, the queries answer through the Studio RPC handlers in the
 * same request, and the response carries the Studio page headers and a 200. The CSP stays the page
 * middleware's, whose nonce the document's stylesheet, state and module script carry.
 */
export const renderEffectUiPage = Effect.fnUntraced(function* (page: PageRequest) {
  const rendered = yield* HtmlServer.renderToHtml(StudioApp, Router.props(StudioRoute), {
    budget: RENDER_BUDGET,
  }).pipe(
    Effect.provide([
      Router.static({
        routes: StudioRoute,
        url: String.concat(page.url.pathname, page.url.search),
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
