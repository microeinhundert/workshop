import { Layer } from 'effect';

import { adminRoutes } from '#src/app/http/admin-controller.ts';
import { assetRoutes } from '#src/app/http/assets-controller.ts';
import { dataRoutes } from '#src/app/http/data-controller.ts';
import { fileRoutes } from '#src/app/http/files-controller.ts';
import { formRoutes } from '#src/app/http/forms-controller.ts';
import { pageRoutes } from '#src/app/http/pages-controller.ts';
import { snapshotFileRoutes } from '#src/app/http/snapshot-files-controller.ts';
import { studioMiddleware } from '#src/app/http/studio-middleware.ts';
import { mcpRoutes } from '#src/app/mcp/mcp-server.ts';

/**
 * The Studio's web layer: every route of the Worker on one `effect/http` router, behind the router-wide middleware,
 * with a plain-text 404 for every other path. Its routes run Effect programs on the application's services and the
 * request's own (its storage and configuration), and the MCP endpoint registers itself.
 */
export const studioRouter = Layer.mergeAll(adminRoutes, assetRoutes, dataRoutes, fileRoutes, formRoutes, pageRoutes, snapshotFileRoutes, mcpRoutes, studioMiddleware);
