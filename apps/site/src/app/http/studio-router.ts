import { createRouter } from 'remix/router';

import { adminController } from '#src/app/http/admin-controller.ts';
import { assetsController } from '#src/app/http/assets-controller.ts';
import { dataController, type RpcHandler } from '#src/app/http/data-controller.ts';
import { answerSafely } from '#src/app/http/effect-boundary.ts';
import { notFoundResponse } from '#src/app/http/error-responses.ts';
import { filesController } from '#src/app/http/files-controller.ts';
import { formsController } from '#src/app/http/forms-controller.ts';
import { pagesController } from '#src/app/http/pages-controller.ts';
import { type McpHandler, platformController } from '#src/app/http/platform-controller.ts';
import { r2CopyController } from '#src/app/http/r2-copy-controller.ts';
import { studioMiddleware } from '#src/app/http/studio-middleware.ts';
import type { FrontendOptions } from '#src/app/http/user-action.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * What the router serves one request with: the browser bundle, the request's Effect boundary and the Effect HTTP
 * handlers of the MCP endpoint and of the pages' RPCs.
 */
interface StudioRouterOptions extends FrontendOptions {
  readonly mcp: McpHandler;
  readonly rpc: RpcHandler;
}

/**
 * The Studio's web layer: one Remix router over the whole route map, behind the router-wide middleware, with a
 * plain-text 404 for every other path.
 */
const createStudioRouter = (options: StudioRouterOptions) => {
  const router = createRouter({
    defaultHandler: notFoundResponse,
    middleware: studioMiddleware(options),
  });

  router.map(studioRoutes.admin, adminController(options.boundary));
  router.map(studioRoutes.assets, assetsController(options.assets));
  router.map(studioRoutes.data, dataController(options.rpc));
  router.map(studioRoutes.files, filesController(options));
  router.map(studioRoutes.forms, formsController(options));
  router.map(studioRoutes.pages, pagesController(options));
  router.map(studioRoutes.platform, platformController(options.mcp));
  router.map(studioRoutes.r2Copy, r2CopyController(options.boundary));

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
