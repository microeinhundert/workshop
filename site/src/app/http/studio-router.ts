import { createRouter } from 'remix/router';

import { assetsController } from '@/app/http/assets-controller';
import { dataController, type RpcHandler } from '@/app/http/data-controller';
import { answerSafely } from '@/app/http/effect-boundary';
import { notFoundResponse } from '@/app/http/error-responses';
import { filesController } from '@/app/http/files-controller';
import { formsController } from '@/app/http/forms-controller';
import { pagesController } from '@/app/http/pages-controller';
import { type McpHandler, platformController } from '@/app/http/platform-controller';
import { studioMiddleware } from '@/app/http/studio-middleware';
import type { FrontendOptions } from '@/app/http/user-action';
import { studioRoutes } from '@/shared/routes/studio-routes';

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
  const router = createRouter({ defaultHandler: notFoundResponse, middleware: studioMiddleware(options) });

  router.map(studioRoutes.assets, assetsController(options.assets));
  router.map(studioRoutes.data, dataController(options.rpc));
  router.map(studioRoutes.files, filesController(options));
  router.map(studioRoutes.forms, formsController(options));
  router.map(studioRoutes.pages, pagesController(options));
  router.map(studioRoutes.platform, platformController(options.mcp));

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
