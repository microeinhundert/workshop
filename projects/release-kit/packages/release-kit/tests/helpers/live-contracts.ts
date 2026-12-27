import { NodeServices } from '@effect/platform-node';
import { Config, Duration, Effect, Function, Layer, Option } from 'effect';
import { FetchHttpClient, HttpClient, type HttpClientRequest } from 'effect/http';

import { UPLOAD_CLIENT } from '#src/app/github-upload-client-layer.ts';

/**
 * The variable that opts a run into the contracts against the live services: their reads only, never a write.
 */
export const LIVE_CONTRACTS_VARIABLE = 'RELEASE_KIT_LIVE_CONTRACTS';

/**
 * How long a reachability probe waits for an answer.
 */
const PROBE_TIMEOUT = Duration.seconds(10);

/**
 * The platform a live service runs on: Node's services, `fetch` as the HTTP client and Node's own for
 * uploads.
 */
export const LIVE_PLATFORM = Layer.mergeAll(NodeServices.layer, FetchHttpClient.layer, UPLOAD_CLIENT);

/**
 * Whether a request is answered with a success: false without a network, behind a proxy that refuses the host, or where
 * the address needs credentials the run lacks.
 */
const answered = Effect.fnUntraced(function* (request: HttpClientRequest.HttpClientRequest) {
  const httpClient = yield* HttpClient.HttpClient;
  const response = yield* httpClient.execute(request).pipe(Effect.timeout(PROBE_TIMEOUT));

  return response.status >= 200 && response.status < 300;
});

/**
 * Whether the live contracts run: the run opted in with {@link LIVE_CONTRACTS_VARIABLE} set to `1`, the probe names a
 * request (it reads the run's environment, such as the repository to read), and that request is answered with a
 * success. Anything else, a failure included, skips them.
 */
export const liveContractsRun = <Failure>(probe: Effect.Effect<Option.Option<HttpClientRequest.HttpClientRequest>, Failure>) => {
  /**
   * Whether the run opted in and the probe's request is answered.
   */
  const decided = Effect.gen(function* () {
    const wanted = yield* Config.String(LIVE_CONTRACTS_VARIABLE).pipe(Config.withDefault(''));

    if (wanted !== '1') {
      return false;
    }

    const request = yield* probe;

    if (Option.isNone(request)) {
      return false;
    }

    return yield* answered(request.value);
  });

  return Effect.runPromise(decided.pipe(Effect.orElseSucceed(Function.constFalse), Effect.provide(FetchHttpClient.layer)));
};
