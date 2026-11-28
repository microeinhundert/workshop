import { StudioRoute } from '#src/app/ui/studio-route.ts';

/**
 * The routes the browser Router takes over: only those an Effect UI page renders, so a link to any other URL is a
 * full page load. The server answers it with its own route where one exists (a file, form, asset, data or platform
 * route of `createStudioRouter` in `app/http/studio-router.ts`), and with the Worker's 404 only when the page router
 * matches it only through `NotFound`, after any redirect (`routeAnswer` of `app/http/effect-ui-pages.ts`).
 */
export const STUDIO_CLIENT_ROUTES = StudioRoute.subset(['Connection', 'ConnectionAnswer', 'Group', 'Groups', 'Home', 'Library', 'Result']);
