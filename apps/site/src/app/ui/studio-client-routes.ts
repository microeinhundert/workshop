import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The routes the browser Router takes over: only those an Effect UI page renders, so a link to any other URL is a
 * full page load. The server answers such a URL with its own route where `createStudioRouter` of
 * `app/http/studio-router.ts` has one (an admin, asset, data, file, form, page or platform route), and otherwise with
 * the Worker's 404. That 404 comes from the router's default handler, or from `routeAnswer` of
 * `app/http/effect-ui-pages.ts` when the page router matches the URL only through `NotFound`, after any redirect.
 */
export const STUDIO_CLIENT_ROUTES = StudioRoute.subset(['Connection', 'ConnectionAnswer', 'Group', 'Groups', 'Home', 'Library', 'Result', 'SnapshotCollection', 'SnapshotCollections', 'SnapshotFavorites', 'Snapshots']);
