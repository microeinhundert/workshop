import { Effect } from 'effect';

import { requestViewer } from '#src/app/http/chatgpt-identity.ts';
import { runStudioProgram } from '#src/app/http/effect-boundary.ts';
import { studioRoute } from '#src/app/http/studio-route.ts';
import { serveStudioRpcs } from '#src/app/rpc/rpc-server.ts';
import { Viewer } from '#src/app/views/viewer.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The pages' RPCs, answered for signed-in users only as the viewer of the request: the handlers run as the user the
 * request names and build links on the request's origin.
 */
const signedInRpcs = Effect.gen(function* () {
  const viewer = yield* requestViewer;

  return yield* Effect.provideService(serveStudioRpcs, Viewer, viewer);
});

/**
 * The route of the pages' RPCs.
 */
export const dataRoutes = studioRoute(studioRoutes.data.rpc, runStudioProgram(studioRoutes.data.rpc.source, signedInRpcs));
