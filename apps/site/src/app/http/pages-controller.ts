import { Layer, Option } from 'effect';

import { renderEffectUiPage } from '#src/app/http/effect-ui-pages.ts';
import { type StudioEndpoint, studioEndpoints, studioRoute } from '#src/app/http/studio-route.ts';
import { type PageRequest, userAction } from '#src/app/http/user-action.ts';

/**
 * The Effect UI page of the requested URL, whose route decodes the page's address and query; the route parameters the
 * router matched are left to it.
 */
const studioPage = (page: PageRequest) => {
  return renderEffectUiPage(page);
};

/**
 * The connection page at the form's action, showing the server's rejection of a posted key with its status.
 */
export const rejectedConnectionPage = (page: PageRequest, message: string, status: number) => {
  const rejection = Option.some({
    message,
    status,
  });

  return renderEffectUiPage(page, rejection);
};

/**
 * One Studio page, which only signed-in users may open.
 */
const pageRoute = (route: StudioEndpoint) => {
  return studioRoute(route, userAction(route, studioPage));
};

/**
 * The routes of the Studio pages, which only signed-in users may open.
 */
export const pageRoutes = Layer.mergeAll(
  pageRoute(studioEndpoints.pages.connection),
  pageRoute(studioEndpoints.pages.group),
  pageRoute(studioEndpoints.pages.groups),
  pageRoute(studioEndpoints.pages.home),
  pageRoute(studioEndpoints.pages.library),
  pageRoute(studioEndpoints.pages.result),
  pageRoute(studioEndpoints.pages.snapshotCollection),
  pageRoute(studioEndpoints.pages.snapshotCollections),
  pageRoute(studioEndpoints.pages.snapshotFavorites),
  pageRoute(studioEndpoints.pages.snapshots),
);
