import { StudioRoute } from '#src/app/ui/studio-route.ts';

/**
 * The routes the browser Router takes over: only those an Effect UI page renders, so a link to any other URL is a
 * full page load, which the server answers with the Worker's 404.
 */
export const STUDIO_CLIENT_ROUTES = StudioRoute.subset(['Connection', 'ConnectionAnswer', 'Group', 'Groups', 'Home', 'Library', 'Result']);
