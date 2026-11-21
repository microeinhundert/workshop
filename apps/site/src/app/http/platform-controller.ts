import { studioRoutes } from '@studio/shared/routes/studio-routes.ts';
import { createController } from 'remix/router';

/**
 * The Effect HTTP handler of the MCP endpoint.
 */
export type McpHandler = (request: Request) => Promise<Response>;

/**
 * The controller delegating the MCP endpoint to its Effect HTTP handler, which authenticates per operation: the
 * platform lists MCP tools without a signed-in user.
 */
export const platformController = (mcp: McpHandler) => {
  return createController(studioRoutes.platform, {
    actions: {
      mcp: ({ request }) => {
        return mcp(request);
      },
    },
  });
};
