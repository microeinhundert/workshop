import { Layer } from 'effect';
import { RpcTest } from 'effect/rpc';

import { studioRpcHandlers } from '#src/app/rpc/rpc-handlers.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';
import { StudioRpcs } from '#src/shared/rpc/contract/studio-rpcs.ts';

/**
 * The Studio RPC client a server render reads through: it calls the Studio RPC handlers in the same request, without
 * HTTP or serialization, so the queries the browser answers over HTTP answer on the server from the same handlers.
 * The handlers run as the request's viewer, so the layer is built per request, inside the page program that provides
 * the `Viewer`.
 */
export const inProcessRpcClient = Layer.effect(StudioRpcClient, RpcTest.makeClient(StudioRpcs)).pipe(Layer.provide(studioRpcHandlers));
