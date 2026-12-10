import { Context, Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { RpcClient, RpcSerialization } from 'effect/rpc';

import { DataRoute } from '#src/shared/model/routes/server-route.ts';
import { StudioRpcs } from '#src/shared/model/rpc/studio-rpcs.ts';

/**
 * The client of the Studio RPCs that the Effect UI queries and commands call. It is the one transport seam of the
 * client data layer: the browser reaches the Worker's RPC endpoint over HTTP ({@link StudioRpcClient.layerHttp}), and
 * a server render answers the same calls in process with the RPC handlers, as the signed-in viewer. The queries and
 * commands stay the same on both sides; only this client is swapped.
 */
export class StudioRpcClient extends Context.Service<StudioRpcClient>()('@microeinhundert/studio-site/shared/client/rpc/studio-rpc-client/StudioRpcClient', {
  make: RpcClient.make(StudioRpcs),
}) {
  /**
   * The client over HTTP to the Worker's RPC endpoint on this origin, with NDJSON framing so streamed results arrive
   * as they are produced.
   */
  static readonly layerHttp = Layer.effect(this, this.make).pipe(
    Layer.provide(
      RpcClient.layerProtocolHttp({
        url: DataRoute.print(DataRoute.Rpc()),
      }).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson])),
    ),
  );
}
