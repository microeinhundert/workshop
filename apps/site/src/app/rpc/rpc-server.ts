import { Effect } from 'effect';
import { HttpRouter } from 'effect/http';
import { RpcSerialization, RpcServer } from 'effect/rpc';

import { studioRpcHandlers } from '#src/app/rpc/rpc-handlers.ts';
import { StudioRpcs } from '#src/shared/rpc/contract/studio-rpcs.ts';

/**
 * Path of the Worker endpoint that answers the calls: the path of `studioRoutes.data.rpc`, which the Remix router
 * delegates here and the browser client posts to.
 */
const RPC_PATH = '/rpc';

/**
 * Answers one HTTP request of Studio RPCs. Each request runs its own RPC server in the request's scope, with the
 * handlers built for it, so no fiber outlives the request; replies are NDJSON, streamed while a stream produces.
 */
const serveStudioRpcs = StudioRpcs.pipe(
  RpcServer.toHttpEffect,
  Effect.flatten,
  Effect.provide([studioRpcHandlers, RpcSerialization.layerNdjson], {
    local: true,
  }),
  Effect.annotateLogs({
    method: 'POST',
    route: RPC_PATH,
  }),
);

/**
 * The Effect HTTP route of the Studio RPCs, which the Remix router admits only for signed-in, same-origin callers.
 */
export const rpcRoutes = HttpRouter.add('POST', RPC_PATH, serveStudioRpcs);
