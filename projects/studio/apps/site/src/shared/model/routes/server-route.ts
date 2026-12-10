import { Route } from '@effect/ui';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The operator's schema-migration endpoints: running the migrations and reading their status.
 */
export const AdminRoute = Route.union({
  Migrate: Route.make('/admin/migrate'),
  Migrations: Route.make('/admin/migrations'),
});

/**
 * The browser scripts and the stylesheet: the script that hydrates a page, and every other content-hashed chunk and the
 * stylesheet by file name (the wildcard, `*`, holds the rest of the path, dots included).
 */
export const AssetRoute = Route.union({
  File: Route.make('/assets/*'),
  Hydrate: Route.make('/assets/hydrate.js'),
});

/**
 * The pages' data calls: the RPC endpoint, which the RPC client takes its URL from.
 */
export const DataRoute = Route.union({
  Rpc: Route.make('/rpc'),
});

/**
 * The native form actions of the connection page: saving a key, at the path of the connection answer page the server
 * shows a rejected key with, and removing it.
 */
export const FormRoute = Route.union({
  Connect: StudioRoute.routes.ConnectionAnswer,
  Disconnect: Route.make('/actions/disconnect'),
});

/**
 * The platform endpoints: the MCP server, which registers its own methods at this path.
 */
export const PlatformRoute = Route.union({
  Mcp: Route.make('/mcp'),
});
