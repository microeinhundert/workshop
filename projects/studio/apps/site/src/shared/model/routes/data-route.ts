import { Route } from '@effect/ui';

/**
 * The pages' data calls: the RPC endpoint, which the RPC client takes its URL from.
 */
export const DataRoute = Route.union({
  Rpc: Route.make('/rpc'),
});
