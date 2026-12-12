import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Layer, Option } from 'effect';
import { HttpClient } from 'effect/http';

import { SIGN_IN_COOKIE } from '#src/features/seeding/api/site-handler.ts';
import { freePort } from '#src/features/site/api/free-port.ts';
import { siteDevServer } from '#src/features/site/api/site-dev-server.ts';
import { freshSiteCache, freshSiteState } from '#src/features/site/api/site-state.ts';
import { standInOrigin, standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';

/**
 * How long the case may take: two dev servers starting at once, each optimizing its dependencies afresh.
 */
const CASE_LIMIT = Duration.toMillis(Duration.minutes(4));

/**
 * The stand-in and the platform the dev servers run on.
 */
const devServerLayer = standInServerLayer.pipe(Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici)));

/**
 * Starts a dev server with a state folder and a dependency cache of its own, loads its connection page as the signed-in
 * local user, and tells the page's status and what the server wrote into its cache folder.
 */
const startedSite = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const standIn = yield* standInOrigin;
  const cacheFolder = yield* freshSiteCache;

  const site = yield* siteDevServer({
    cacheFolder,
    devTools: false,
    fixedClock: true,
    port: yield* freePort,
    repick: Option.some(freePort),
    standInOrigin: standIn,
    stateFolder: yield* freshSiteState,
  });

  const page = yield* HttpClient.get(`${site.origin}/connect`, {
    headers: {
      cookie: SIGN_IN_COOKIE,
    },
  });

  return {
    cacheEntries: yield* fileSystem.readDirectory(cacheFolder),
    cacheFolder,
    status: page.status,
  };
});

layer(devServerLayer, {
  excludeTestServices: true,
})("The Site's dev server", (it) => {
  it.effect(
    'starts beside another one at the same time, each optimizing its dependencies into a cache of its own',
    () => {
      return Effect.gen(function* () {
        const [first, second] = yield* Effect.all([startedSite(), startedSite()], {
          concurrency: 'unbounded',
        });

        assert.strictEqual(first.status, 200);
        assert.strictEqual(second.status, 200);
        assert.notStrictEqual(first.cacheFolder, second.cacheFolder);
        assert.isNotEmpty(first.cacheEntries);
        assert.isNotEmpty(second.cacheEntries);
      });
    },
    CASE_LIMIT,
  );
});
