import { Effect } from 'effect';
import { RpcSerialization, RpcServer } from 'effect/rpc';

import { studioRpcHandlers } from '#src/app/rpc/rpc-handlers.ts';
import { StudioRpcs } from '#src/shared/rpc/contract/studio-rpcs.ts';

/**
 * Path of the Worker endpoint that answers the calls, the one `studioRoutes.data.rpc` names, which the browser client
 * posts to; the logs of its requests name it.
 */
const RPC_PATH = '/rpc';

/**
 * Answers one HTTP request of Studio RPCs for the viewer of the request, which the data route admits only when signed
 * in. Each request runs its own RPC server in the request's scope, with the
 * handlers built for it, so no fiber outlives the request; replies are NDJSON, streamed while a stream produces.
 */
export const serveStudioRpcs = StudioRpcs.pipe(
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
