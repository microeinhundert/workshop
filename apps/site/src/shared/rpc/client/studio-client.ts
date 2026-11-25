import { Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { AtomRpc } from 'effect/reactivity';
import { RpcClient, RpcSerialization } from 'effect/rpc';

import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { StudioRpcs } from '#src/shared/rpc/contract/studio-rpcs.ts';

/**
 * The client of the Studio RPCs as the pages use it: over HTTP to the Worker's RPC endpoint on this origin, with
 * NDJSON framing so streamed results arrive as they are produced.
 */
export class StudioClient extends AtomRpc.Service<StudioClient>()('StudioClient', {
  group: StudioRpcs,
  protocol: RpcClient.layerProtocolHttp({
    url: studioRoutes.data.rpc.href(),
  }).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson])),
}) {}
