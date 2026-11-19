import { createController, createRouter } from 'remix/router';

import { requireChatGptUser } from '@/app/http/chatgpt-identity';
import { answerSafely } from '@/app/http/effect-boundary';
import { filesController } from '@/app/http/file-actions';
import { formsController } from '@/app/http/form-actions';
import { pagesController } from '@/app/http/page-programs';
import type { FrontendOptions } from '@/app/http/page-runtime';
import { notFoundResponse } from '@/app/http/responses';
import { assetsController } from '@/app/http/script-assets';
import { studioMiddleware } from '@/app/http/studio-middleware';
import type { RpcCaller } from '@/app/rpc/rpc-handlers';
import { studioRoutes } from '@/shared/ui/routes';

/**
 * What the router serves one request with: the browser bundle, the request's Effect boundary and the Effect HTTP
 * handlers of the platform endpoints and of the pages' RPCs.
 */
export interface StudioRouterOptions extends FrontendOptions {
  readonly api: (request: Request) => Promise<Response>;
  readonly rpc: (request: Request, caller: RpcCaller['Service']) => Promise<Response>;
}

/**
 * The controller delegating the pages' RPCs to their Effect HTTP handler, for signed-in users only; the handlers
 * run as the user the router authenticated and build links on the request's origin.
 */
const dataController = (options: StudioRouterOptions) => {
  return createController(studioRoutes.data, {
    actions: {
      rpc: ({ auth, request, url }) => {
        return options.rpc(request, { origin: url.origin, userId: auth.identity });
      },
    },
    middleware: [requireChatGptUser],
  });
};

/**
 * The controller delegating the MCP endpoint and the JSON API to the Effect HTTP handler, which authenticates per
 * operation: the platform lists MCP tools without a signed-in user.
 */
const platformController = (options: StudioRouterOptions) => {
  return createController(studioRoutes.platform, {
    actions: {
      api: ({ request }) => {
        return options.api(request);
      },
      mcp: ({ request }) => {
        return options.api(request);
      },
    },
  });
};

/**
 * The Studio's web layer: one Remix router over the whole route map, behind the router-wide middleware, with a
 * plain-text 404 for every other path.
 */
const createStudioRouter = (options: StudioRouterOptions) => {
  const router = createRouter({ defaultHandler: notFoundResponse, middleware: studioMiddleware(options) });

  router.map(studioRoutes.assets, assetsController(options.assets));
  router.map(studioRoutes.data, dataController(options));
  router.map(studioRoutes.files, filesController(options));
  router.map(studioRoutes.forms, formsController(options));
  router.map(studioRoutes.pages, pagesController(options));
  router.map(studioRoutes.platform, platformController(options));

  return router;
};

/**
 * Answers one request through the Studio router; anything the router throws becomes the reported, opaque 500.
 */
export const serveStudio = (options: StudioRouterOptions, request: Request) => {
  const router = createStudioRouter(options);

  return answerSafely(options.boundary, request, (incoming) => {
    return router.fetch(incoming);
  });
};
