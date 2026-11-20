import { Effect, flow, Function, Option } from 'effect';
import { HttpClient, HttpClientRequest } from 'effect/http';
import { RpcClient, RpcSerialization } from 'effect/rpc';

import { ORIGIN, OWNER } from '#tests/helpers/addresses.ts';
import { stubClient } from '#tests/helpers/http-client-stub.ts';
import type { Handler } from '#tests/helpers/worker-requests.ts';
import { studioRoutes } from '@/shared/routes/studio-routes';
import { StudioRpcs } from '@/shared/rpc/studio-rpcs';

/**
 * Who a fixture RPC client calls as: the signed-in user, or nobody, and the origin a browser would report.
 */
interface RpcCallerOptions {
  readonly requestOrigin?: string;
  readonly user?: null | string;
}

/**
 * Absolute URL of the Studio RPC endpoint on the fixture origin.
 */
const RPC_URL = `${ORIGIN}${studioRoutes.data.rpc.href()}`;

/**
 * The headers a browser and the Sites platform add to an RPC request from a Studio page.
 */
const callerHeaders = ({ requestOrigin = ORIGIN, user = OWNER }: RpcCallerOptions) => {
  const signedIn = Option.match(Option.fromNullOr(user), {
    onNone: Function.constant({}),
    onSome: (id) => {
      return { 'oai-authenticated-user-id': id };
    },
  });

  return { ...signedIn, origin: requestOrigin };
};

/**
 * An HTTP client that sends RPC requests as the caller to the fixture's Worker handler instead of the network.
 */
const callerClient = Effect.fnUntraced(function* (handler: Handler, options: RpcCallerOptions) {
  /**
   * Answers a request with the fixture's Worker.
   */
  const fetch: typeof globalThis.fetch = (input, init) => {
    return handler(new Request(input, init));
  };

  const client = yield* stubClient(fetch);

  return HttpClient.mapRequest(client, flow(HttpClientRequest.prependUrl(RPC_URL), HttpClientRequest.setHeaders(callerHeaders(options))));
});

/**
 * The RPC-over-HTTP protocol that reaches the fixture's Worker handler as the caller.
 */
const callerProtocol = Effect.fnUntraced(function* (handler: Handler, options: RpcCallerOptions) {
  const client = yield* callerClient(handler, options);

  return yield* RpcClient.makeProtocolHttp(client);
});

/**
 * Creates RPC clients of the Studio contract that call the fixture's Worker over HTTP, as Studio pages do.
 */
export const rpcClients = (handler: Handler) => {
  return (options: RpcCallerOptions = {}) => {
    return RpcClient.make(StudioRpcs).pipe(Effect.provideServiceEffect(RpcClient.Protocol, callerProtocol(handler, options)), Effect.provideService(RpcSerialization.RpcSerialization, RpcSerialization.ndjson));
  };
};
