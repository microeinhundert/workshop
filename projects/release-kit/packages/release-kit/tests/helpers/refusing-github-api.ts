import { NodeHttpServer } from '@effect/platform-node';
import { Array, Effect, Layer, Ref } from 'effect';
import { HttpRouter, type HttpServerRequest, HttpServerResponse } from 'effect/http';

/**
 * A local stand-in for GitHub's REST API that refuses every request with a 403 and records the `authorization` header
 * of each into the given ref, so a run of the bin reaches no real host. Its address is
 * `HttpServer.addressFormattedWith`.
 */
export const refusingGitHubApi = (authorizations: Ref.Ref<readonly string[]>) => {
  /**
   * Records the request's `authorization` header and refuses it.
   */
  const refuse = Effect.fn('refuse')(function* (request: HttpServerRequest.HttpServerRequest) {
    yield* Ref.update(authorizations, Array.append(request.headers.authorization ?? ''));

    return yield* HttpServerResponse.json(
      {
        message: 'Forbidden',
      },
      {
        status: 403,
      },
    );
  });

  return HttpRouter.serve(HttpRouter.add('*', '/*', refuse), {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(Layer.provideMerge(NodeHttpServer.layerTest));
};
