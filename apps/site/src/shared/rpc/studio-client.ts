import { Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { AtomRpc } from 'effect/reactivity';
import { RpcClient, RpcSerialization } from 'effect/rpc';

import { STUDIO_RPC_PATH, StudioRpcs } from '#src/shared/rpc/studio-rpcs.ts';

/**
 * Reactivity keys of the queries that show saved generations; every deletion, repeat and group addition invalidates
 * them.
 */
export const GENERATION_KEYS = ['generations'];

/**
 * Reactivity keys of the queries that show whether generations are favorites; every favorite change invalidates them,
 * and leaves the live progress of a group, which shows no saved favorite, running.
 */
export const FAVORITE_KEYS = ['favorites'];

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
