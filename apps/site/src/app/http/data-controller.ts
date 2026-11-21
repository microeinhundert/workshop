import { createController } from 'remix/router';

import { requireChatGptUser } from '#src/app/http/chatgpt-identity.ts';
import type { Viewer } from '#src/app/views/viewer.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The Effect HTTP handler of the pages' RPCs, run as the given viewer.
 */
export type RpcHandler = (request: Request, viewer: Viewer['Service']) => Promise<Response>;

/**
 * The controller delegating the pages' RPCs to their Effect HTTP handler, for signed-in users only; the handlers
 * run as the user the router authenticated and build links on the request's origin.
 */
export const dataController = (rpc: RpcHandler) => {
  return createController(studioRoutes.data, {
    actions: {
      rpc: ({ auth, request, url }) => {
        return rpc(request, {
          origin: url.origin,
          userId: auth.identity,
        });
      },
    },
    middleware: [requireChatGptUser],
  });
};
