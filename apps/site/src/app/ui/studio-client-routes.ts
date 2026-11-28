import { StudioRoute } from '#src/app/ui/studio-route.ts';

/**
 * The routes the browser Router takes over: only those an Effect UI page renders, so a link to any other page loads
 * the Remix page from the server.
 */
export const STUDIO_CLIENT_ROUTES = StudioRoute.subset(['Connection', 'ConnectionAnswer', 'Group', 'Groups', 'Home', 'Library', 'Result']);
