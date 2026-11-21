import { Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { AtomRpc } from 'effect/reactivity';
import { RpcClient, RpcSerialization } from 'effect/rpc';

import { STUDIO_RPC_PATH, StudioRpcs } from '#src/shared/rpc/studio-rpcs.ts';

/**
 * Reactivity keys of the queries that show saved generations; every deletion and favorite change invalidates them.
 */
export const GENERATION_KEYS = ['generations'];

/**
 * The client of the Studio RPCs as the pages use it: over HTTP to the Worker's RPC endpoint on this origin, with
 * NDJSON framing so streamed results arrive as they are produced.
 */
export class StudioClient extends AtomRpc.Service<StudioClient>()('StudioClient', {
  group: StudioRpcs,
  protocol: RpcClient.layerProtocolHttp({
    url: STUDIO_RPC_PATH,
  }).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson])),
}) {}
