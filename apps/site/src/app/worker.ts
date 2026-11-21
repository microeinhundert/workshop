import { Cause, ConfigProvider, Context, Effect, Layer, ManagedRuntime } from 'effect';
import { Aead, SecureRandom } from 'effect/crypto';
import { HttpRouter } from 'effect/http';
import { assetVersion, browserBoot, browserFiles, browserScript, stylesheet } from 'studio:assets';

import { applicationLayer } from '#src/app/application-layer.ts';
import { serveStudio } from '#src/app/http/studio-router.ts';
import { UserData } from '#src/app/lib/user-data.ts';
import { mcpRoutes } from '#src/app/mcp/mcp-server.ts';
import { r2UserData } from '#src/app/r2-user-data.ts';
import { requestBoundary } from '#src/app/request-boundary.ts';
import { rpcRoutes } from '#src/app/rpc/rpc-server.ts';
import { Viewer } from '#src/app/views/viewer.ts';
import type { Environment } from '#src/app/worker-environment.ts';

/**
 * The crypto services the credential vaults of every request seal keys with.
 */
const VAULT_CRYPTO = Effect.gen(function* () {
  const aead = yield* Aead.Aead;
  const random = yield* SecureRandom.SecureRandom;

  return {
    aead,
    random,
  };
});

/**
 * Closes a web handler; a disposal that rejects is a defect of the application.
 */
const disposing = (dispose: () => Promise<void>) => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: dispose,
  }).pipe(Effect.catch(Effect.failCause));
};

/**
 * Builds the application runtime once and returns the Worker's fetch handler. The Remix router serves every
 * request; its actions run Effect programs on the runtime and delegate the MCP endpoint and the pages' RPCs to Effect HTTP
 * handlers sharing its memo map. All receive the request's bindings as request context: its storage and the
 * configuration provider every `Config` of the request reads. Tests pass `replacements` for the services they control
 * and release the application with `dispose`, which closes the handlers and then the runtime they share.
 */
export const createApplication = (replacements?: Layer.Layer<never>) => {
  const memoMap = Layer.makeMemoMapUnsafe();
  const live = applicationLayer(replacements);

  const runtime = ManagedRuntime.make(live, {
    memoMap,
  });

  // Builds the application synchronously before the MCP and RPC handlers share it through the memo map.
  const crypto = runtime.runSync(VAULT_CRYPTO);

  const mcp = HttpRouter.toWebHandler(mcpRoutes.pipe(Layer.provideMerge(live)), {
    disableLogger: true,
    memoMap,
  });

  const rpc = HttpRouter.toWebHandler(rpcRoutes.pipe(Layer.provideMerge(live)), {
    disableLogger: true,
    memoMap,
  });

  const assets = {
    boot: browserBoot,
    files: browserFiles,
    script: browserScript,
    stylesheet,
    version: assetVersion,
  };

  /**
   * Serves one request with its Worker bindings.
   */
  const fetch = (request: Request, environment: Environment) => {
    const requestContext = Context.make(UserData, r2UserData(crypto, environment)).pipe(Context.add(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(environment)));

    return serveStudio(
      {
        assets,
        boundary: requestBoundary(runtime, requestContext),
        mcp: (incoming) => {
          return mcp.handler(incoming, requestContext);
        },
        rpc: (incoming, viewer) => {
          return rpc.handler(incoming, Context.add(requestContext, Viewer, viewer));
        },
      },
      request,
    );
  };

  const dispose = Effect.all([disposing(mcp.dispose), disposing(rpc.dispose)], {
    concurrency: 'unbounded',
    discard: true,
  }).pipe(Effect.andThen(runtime.disposeEffect));

  return {
    dispose,
    fetch,
  };
};

/**
 * The Cloudflare Worker entry point; one application runtime serves every request of the isolate.
 */
const worker = {
  fetch: createApplication().fetch,
};

export default worker;
