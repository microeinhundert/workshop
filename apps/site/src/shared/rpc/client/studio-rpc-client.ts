import { Context, Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { RpcClient, RpcSerialization } from 'effect/rpc';

import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { StudioRpcs } from '#src/shared/rpc/contract/studio-rpcs.ts';

/**
 * The client of the Studio RPCs that the Effect UI queries and commands call. It is the one transport seam of the
 * client data layer: the browser reaches the Worker's RPC endpoint over HTTP ({@link StudioRpcClient.layerHttp}), and
 * a server render answers the same calls in process with the RPC handlers, as the signed-in viewer. The queries and
 * commands stay the same on both sides; only this client is swapped.
 */
export class StudioRpcClient extends Context.Service<StudioRpcClient>()('@studio/site/shared/rpc/client/studio-rpc-client/StudioRpcClient', {
  make: RpcClient.make(StudioRpcs),
}) {
  /**
   * The client over HTTP to the Worker's RPC endpoint on this origin, with NDJSON framing so streamed results arrive
   * as they are produced.
   */
  static readonly layerHttp = Layer.effect(this, this.make).pipe(
    Layer.provide(
      RpcClient.layerProtocolHttp({
        url: studioRoutes.data.rpc.href(),
      }).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson])),
    ),
  );
}
