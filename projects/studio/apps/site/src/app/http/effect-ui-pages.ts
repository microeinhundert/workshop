import { type Route, Router } from '@effect/ui';
import { HtmlServer } from '@effect/ui/html';
import { Clipboard } from '@microeinhundert/studio-ui/shared/ui/clipboard/clipboard.ts';
import { Array, DateTime, Duration, Effect, Function, Layer, Option, Predicate, String, Struct } from 'effect';
import { HttpServerResponse, Url, UrlParams } from 'effect/http';

import { hydrateHref, stylesheetHref } from '#src/app/http/asset-urls.ts';
import { PRIVATE_UNCACHED } from '#src/app/http/cache-policies.ts';
import { failureStatus, notFoundResponse } from '#src/app/http/error-responses.ts';
import type { FrontendAssets } from '#src/app/http/frontend-assets.ts';
import { pickUserPorts, UserData, type UserPorts } from '#src/app/lib/user-data.ts';
import { inProcessRpcClient } from '#src/app/rpc/in-process-rpc-client.ts';
import type { StudioAppModel } from '#src/app/ui/studio-app/studio-app-messages.ts';
import { StudioApp } from '#src/app/ui/studio-app/studio-app.ts';
import { studioSsrDocument, type StudioSsrDocumentAssets } from '#src/app/ui/studio-ssr-document.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The user data of a request that already runs as its viewer: opening it answers the repositories the request opened,
 * so the RPC handlers a server render calls in process reuse them instead of opening the viewer's storage again.
 */
const openedUserData = Layer.effect(
  UserData,
  Effect.context<UserPorts>().pipe(
    Effect.map(pickUserPorts),
    Effect.map((ports) => {
      return UserData.of({
        open: () => {
          return Effect.succeed(ports);
        },
      });
    }),
  ),
);

/**
 * How long a server render waits for its Layers and queries before it ships their loading state for the client to
 * fetch: Effect UI's default.
 */
const RENDER_BUDGET = Duration.millis(500);

/**
 * What an Effect UI page renders from its request: the URL, the request's CSP nonce and the deployed assets its
 * document links. A page request carries them, so the pages controller hands its request on unchanged.
 */
export interface EffectUiPageRequest {
  readonly assets: FrontendAssets;
  readonly nonce: string;
  readonly url: URL;
}

/**
 * The headers of every Studio page: private and uncached (`PRIVATE_UNCACHED`), because a page carries user data and a
 * per-request nonce, with the referrer withheld and the content type not sniffed.
 */
const PAGE_HEADERS = {
  'cache-control': PRIVATE_UNCACHED,
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
};

/**
 * The content type of every Studio page.
 */
const PAGE_CONTENT_TYPE = 'text/html; charset=UTF-8';

/**
 * The path and search of a URL, the form the Studio routes resolve and a same-origin redirect names.
 */
const pathAndSearch = (url: URL) => {
  return String.concat(url.pathname, url.search);
};

/**
 * The URL without the given search keys, the others kept.
 */
const withoutSearchKeys = (url: URL, keys: readonly string[]) => {
  return Url.modifyUrlParams(url, (params) => {
    return Array.reduce(keys, params, UrlParams.remove);
  });
};

/**
 * Where a URL whose search names values its route cannot decode is redirected: the printed route when the URL was
 * also redirected, which leaves those keys out, else the URL without those keys.
 */
const decodableLocation = (url: URL, resolved: Route.Resolved<typeof StudioRoute.Type>) => {
  if (resolved.redirected) {
    return StudioRoute.print(resolved.route);
  }

  return pathAndSearch(withoutSearchKeys(url, resolved.invalid));
};

/**
 * A redirect of a page request to the given same-origin location, uncached like the pages themselves.
 */
const pageRedirect = (location: string, status: number) => {
  return HttpServerResponse.redirect(location, {
    headers: PAGE_HEADERS,
    status,
  });
};

/**
 * The answer the Effect UI pages give a URL before any page renders, if they give one, as `Route.Resolved` and the
 * Gotchas of `HtmlServer.renderToHtml` prescribe: a URL whose search names a value its route cannot decode is a
 * temporary redirect (307), since the same value may decode later, to the URL without those keys, or to the printed
 * route when the URL was also redirected; a redirected or normalised URL is a permanent redirect (308) to the printed
 * route, as the HTTP server of Effect UI answers: the router registers every page with its trailing-slash twin, so
 * `/library/` is answered with the 308 to `/library`, search kept; a URL no page route matches, once any redirect is
 * answered, is the Worker's 404 (ARCHITECTURE.md, "Effect UI pages"). Every location is a same-origin path.
 */
export const routeAnswer = (url: URL): Option.Option<HttpServerResponse.HttpServerResponse> => {
  const resolution = StudioRoute.resolve(pathAndSearch(url));

  if (Option.isNone(resolution)) {
    return Option.some(notFoundResponse());
  }

  if (Array.isReadonlyArrayNonEmpty(resolution.value.invalid)) {
    return Option.some(pageRedirect(decodableLocation(url, resolution.value), 307));
  }

  if (resolution.value.redirected) {
    return Option.some(pageRedirect(StudioRoute.print(resolution.value.route), 308));
  }

  if (resolution.value.notFound) {
    return Option.some(notFoundResponse());
  }

  return Option.none();
};

/**
 * How the server answers a form posted without JavaScript that it rejected: with the failure the page shows, and the
 * status of the failure.
 */
export interface EffectUiRejection {
  readonly message: string;
  readonly status: number;
}

/**
 * The status of a page whose lookup failed: that of its Studio failure, as every Studio failure is answered (404 for
 * a group that does not exist for the viewer), or an opaque 500 for a lookup that failed without one.
 */
const lookupStatus = (failure: (typeof StudioAppModel.Type)['failedLookup']) => {
  return Option.map(failure, (tag) => {
    if (Predicate.isUndefined(tag)) {
      return 500;
    }

    return failureStatus(tag);
  });
};

/**
 * The status of a rendered page: the rejection's, else that of the failed lookup its root holds, else a 200.
 */
const pageStatus = (rejection: Option.Option<EffectUiRejection>, model: typeof StudioAppModel.Type) => {
  return Option.match(rejection, {
    onNone: () => {
      return Option.getOrElse(lookupStatus(model.failedLookup), Function.constant(200));
    },
    onSome: Struct.get('status'),
  });
};

/**
 * The response of a page Effect UI rendered: the Studio document around it with the page headers and its
 * status: a 200, the rejection's status for a page that answers a rejected form, or the failure's status for a page
 * whose root holds a failed lookup. A render whose root never initialised has no page to show, so it ends as a defect,
 * which the Studio answers with an opaque 500.
 */
export const effectUiPageResponse = Effect.fnUntraced(function* (assets: StudioSsrDocumentAssets, rendered: HtmlServer.Rendered<typeof StudioAppModel.Type>, rejection: Option.Option<EffectUiRejection>) {
  if (Predicate.isUndefined(rendered.model)) {
    return yield* Effect.die('An Effect UI page rendered without its root');
  }

  return HttpServerResponse.text(studioSsrDocument(assets, rendered), {
    contentType: PAGE_CONTENT_TYPE,
    headers: PAGE_HEADERS,
    status: pageStatus(rejection, rendered.model),
  });
});

/**
 * The props of the Studio root at the Router's route, with the server's rejection of a posted form when there is one.
 */
const studioAppProps = (rejection: Option.Option<EffectUiRejection>) => {
  return Effect.map(Router.props(StudioRoute), (props) => {
    return Option.match(rejection, {
      onNone: Function.constant(props),
      onSome: ({ message }) => {
        return {
          ...props,
          rejection: message,
        };
      },
    });
  });
};

/**
 * Renders the requested URL with the Effect UI Studio app inside the Studio document, as the request's viewer: the
 * route comes from the URL through a Router fixed at it, and the queries answer through the Studio RPC handlers in the
 * same request. A form posted without JavaScript that the server rejected renders at its action with the `rejection`,
 * which the root's props carry and its status answers with; a page whose group could not be loaded answers with the
 * failure's status. Only a render with a rejection ships the root's props (`includeProps`), the one prop the URL does
 * not carry, which the browser hydrates with; every other hydrates with the props of the URL. A URL the pages answer
 * before rendering gets its redirect or 404 (see `routeAnswer`); every other gets `effectUiPageResponse`. The CSP stays
 * the page middleware's, whose nonce the document's stylesheet and module script carry.
 */
export const renderEffectUiPage = Effect.fnUntraced(function* (page: EffectUiPageRequest, rejection: Option.Option<EffectUiRejection> = Option.none()) {
  const url = pathAndSearch(page.url);
  const answer = routeAnswer(page.url);

  if (Option.isSome(answer)) {
    return answer.value;
  }

  const rendered = yield* HtmlServer.renderToHtml(StudioApp, studioAppProps(rejection), {
    budget: RENDER_BUDGET,
    includeProps: Option.isSome(rejection),
  }).pipe(
    Effect.provide([
      Router.static({
        routes: StudioRoute,
        url,
      }),
      inProcessRpcClient.pipe(Layer.provide(openedUserData)),
      Clipboard.layerBrowser,
      // Only the pages' ViewerZone Subscription needs it, and Subscriptions never run on the server; UTC is how the
      // server tells dates.
      DateTime.layerCurrentZoneOffset(0),
    ]),
  );

  return yield* effectUiPageResponse(
    {
      nonce: page.nonce,
      scriptHref: hydrateHref(page.assets),
      stylesheetHref: stylesheetHref(page.assets),
    },
    rendered,
    rejection,
  );
});
