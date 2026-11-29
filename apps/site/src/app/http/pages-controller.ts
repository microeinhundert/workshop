import { Effect, Layer, Option } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { renderEffectUiPage } from '#src/app/http/effect-ui-pages.ts';
import { studioRoute } from '#src/app/http/studio-route.ts';
import { type PageRequest, userAction } from '#src/app/http/user-action.ts';
import type { RouteDescription } from '#src/shared/routes/route-pattern.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The Effect UI page of the requested URL, whose route decodes the page's address and query; the route parameters the
 * router matched are left to it.
 */
const studioPage = (page: PageRequest) => {
  return Effect.map(renderEffectUiPage(page), HttpServerResponse.fromWeb);
};

/**
 * The connection page at the form's action, showing the server's rejection of a posted key with its status.
 */
export const rejectedConnectionPage = (page: PageRequest, message: string, status: number) => {
  const rejection = Option.some({
    message,
    status,
  });

  return Effect.map(renderEffectUiPage(page, rejection), HttpServerResponse.fromWeb);
};

/**
 * One Studio page, which only signed-in users may open.
 */
const pageRoute = (route: RouteDescription) => {
  return studioRoute(route, userAction(route, studioPage));
};

/**
 * The routes of the Studio pages, which only signed-in users may open.
 */
export const pageRoutes = Layer.mergeAll(
  pageRoute(studioRoutes.pages.connection),
  pageRoute(studioRoutes.pages.group),
  pageRoute(studioRoutes.pages.groups),
  pageRoute(studioRoutes.pages.home),
  pageRoute(studioRoutes.pages.library),
  pageRoute(studioRoutes.pages.result),
);
