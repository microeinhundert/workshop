import { Route } from '@effect/ui';

/**
 * The platform endpoints: the MCP server, which registers its own methods at this path.
 */
export const PlatformRoute = Route.union({
  Mcp: Route.make('/mcp'),
});
