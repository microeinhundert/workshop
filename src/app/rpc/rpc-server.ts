import { Effect } from 'effect';
import { HttpRouter } from 'effect/http';
import { RpcSerialization, RpcServer } from 'effect/rpc';

import { studioRpcHandlers } from '@/app/rpc/rpc-handlers';
import { StudioRpcs } from '@/shared/rpc/studio-rpcs';

/**
 * Path the Remix router delegates the Studio RPCs to.
 */
const RPC_PATH = '/rpc';

/**
 * Answers one HTTP request of Studio RPCs. Each request runs its own RPC server in the request's scope, with the
 * handlers built for it, so no fiber outlives the request; replies are NDJSON, streamed while a stream produces.
 */
const serveStudioRpcs = Effect.flatten(RpcServer.toHttpEffect(StudioRpcs)).pipe(
  Effect.provide([studioRpcHandlers, RpcSerialization.layerNdjson], { local: true }),
  Effect.annotateLogs({ method: 'POST', route: RPC_PATH }),
);

/**
 * The Effect HTTP route of the Studio RPCs, which the Remix router admits only for signed-in, same-origin callers.
 */
export const rpcRoutes = HttpRouter.add('POST', RPC_PATH, serveStudioRpcs);
