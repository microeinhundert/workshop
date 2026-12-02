import { Route } from '@effect/ui';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The native form actions of the connection page: saving a key, at the path of the connection answer page the server
 * shows a rejected key with, and removing it.
 */
export const FormRoute = Route.union({
  Connect: StudioRoute.routes.ConnectionAnswer,
  Disconnect: Route.make('/actions/disconnect'),
});
