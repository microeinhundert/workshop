import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Layer, Option, Path, pipe, Schedule, String } from 'effect';
import { HttpClient } from 'effect/http';

import type { Scenario } from '#src/features/scenarios/model/scenario.ts';
import { seedSite } from '#src/features/seeding/api/seed-site.ts';
import { SIGN_IN_COOKIE } from '#src/features/seeding/api/site-handler.ts';
import { freePort } from '#src/features/site/api/free-port.ts';
import { siteDevServer } from '#src/features/site/api/site-dev-server.ts';
import { freshSiteCache, freshSiteState } from '#src/features/site/api/site-state.ts';
import { standInOrigin, standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';

/**
 * How long one case may take: a dev server start, a seeding run and three page loads.
 */
const CASE_LIMIT = Duration.toMillis(Duration.minutes(2));

/**
 * The stand-in and the platform the dev server and the seeding run on.
 */
const seedingLayer = standInServerLayer.pipe(Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici)));

/**
 * What a server render ships in place of data it could not load within its budget (`RENDER_BUDGET` of the Site's
 * `effect-ui-pages.ts`, 500 ms), for the browser to load: a busy region holding a stand-in, which a dev server under
 * load renders for a page whose queries it answers late.
 */
const LOADING_REGION = 'aria-busy="true"';

/**
 * Pause between two loads of a page whose server render shipped its loading state.
 */
const RELOAD_INTERVAL = Schedule.spaced(Duration.millis(250));

/**
 * The text of a page of the app, loaded as the signed-in local user.
 */
const pageText = Effect.fnUntraced(function* (siteOrigin: string, path: string) {
  const response = yield* HttpClient.get(String.concat(siteOrigin, path), {
    headers: {
      cookie: SIGN_IN_COOKIE,
    },
  });

  assert.strictEqual(response.status, 200);

  return yield* response.text;
});

/**
 * The text of a page of the app whose server render holds its data: loaded again while it ships its loading state.
 */
const renderedPageText = (siteOrigin: string, path: string) => {
  return Effect.repeat(pageText(siteOrigin, path), {
    schedule: RELOAD_INTERVAL,
    until: (text) => {
      return !pipe(text, String.includes(LOADING_REGION));
    },
  });
};

/**
 * Seeds a scenario on an empty Site, kept in a state folder of its own, and loads the library, the groups and the
 * connection page through the app; also tells the state folder and whether the Site's database was made in it.
 */
const seeded = Effect.fnUntraced(function* (scenario: Scenario) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const standIn = yield* standInOrigin;
  const stateFolder = yield* freshSiteState;

  const site = yield* siteDevServer({
    cacheFolder: yield* freshSiteCache,
    devTools: false,
    fixedClock: true,
    port: yield* freePort,
    repick: Option.some(freePort),
    standInOrigin: standIn,
    stateFolder,
  });

  yield* seedSite(
    {
      siteOrigin: site.origin,
      standInOrigin: standIn,
    },
    scenario,
  );

  return {
    connection: yield* renderedPageText(site.origin, '/connect'),
    databaseInStateFolder: yield* fileSystem.exists(path.join(stateFolder, 'v3', 'd1')),
    groups: yield* renderedPageText(site.origin, '/groups'),
    library: yield* renderedPageText(site.origin, '/'),
    stateFolder,
  };
}, Effect.scoped);

layer(seedingLayer, {
  excludeTestServices: true,
})('Seeding a site', (it) => {
  it.effect('starts no seeding run for a scenario without steps, so no Site needs to answer', () => {
    return Effect.gen(function* () {
      const standIn = yield* standInOrigin;

      yield* seedSite(
        {
          siteOrigin: 'http://127.0.0.1:9',
          standInOrigin: standIn,
        },
        [],
      );
    });
  });

  it.effect(
    'leaves an empty library and no key for an empty scenario',
    () => {
      return Effect.gen(function* () {
        const pages = yield* seeded([
          {
            builder: 'empty-library',
          },
        ]);

        assert.include(pages.library, 'Your library starts here');
        assert.include(pages.connection, 'Not connected');
      });
    },
    CASE_LIMIT,
  );

  it.effect(
    'keeps the local storage in a state folder of its own run, so a run beside it does not share its database, and removes it when the run ends',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const pages = yield* seeded([
          {
            builder: 'connected-key',
          },
        ]);

        const kept = yield* fileSystem.exists(pages.stateFolder);

        assert.isTrue(pages.databaseInStateFolder);
        assert.isFalse(kept);
      });
    },
    CASE_LIMIT,
  );

  it.effect(
    'connects a key without creating a generation',
    () => {
      return Effect.gen(function* () {
        const pages = yield* seeded([
          {
            builder: 'connected-key',
          },
        ]);

        assert.notInclude(pages.connection, 'Not connected');
        assert.include(pages.library, 'Your library starts here');
      });
    },
    CASE_LIMIT,
  );

  it.effect(
    'shows as many ready images as were completed',
    () => {
      return Effect.gen(function* () {
        const pages = yield* seeded([
          {
            builder: 'completed-generations',
            count: 2,
          },
        ]);

        assert.include(pages.library, '2 images');
        assert.lengthOf(String.split(pages.library, 'data-state="ready"'), 3);
      });
    },
    CASE_LIMIT,
  );

  it.effect(
    'shows a generation group of the requested size that is still generating',
    () => {
      return Effect.gen(function* () {
        const pages = yield* seeded([
          {
            builder: 'group-in-progress',
            size: 3,
          },
        ]);

        assert.include(pages.groups, '1 group');
        assert.include(pages.groups, '0 of 3 ready');
        assert.lengthOf(String.split(pages.library, 'data-state="generating"'), 4);
      });
    },
    CASE_LIMIT,
  );

  it.effect(
    'shows the failed generation as an image that did not finish',
    () => {
      return Effect.gen(function* () {
        const pages = yield* seeded([
          {
            builder: 'failed-generation',
          },
        ]);

        assert.include(pages.library, '1 image');
        assert.include(pages.library, 'data-state="failed"');
      });
    },
    CASE_LIMIT,
  );

  it.effect(
    'builds every step of a combined scenario',
    () => {
      return Effect.gen(function* () {
        const pages = yield* seeded([
          {
            builder: 'completed-generations',
            count: 1,
          },
          {
            builder: 'failed-generation',
          },
          {
            builder: 'group-in-progress',
            size: 2,
          },
        ]);

        assert.include(pages.library, '4 images');
        assert.include(pages.library, 'data-state="ready"');
        assert.include(pages.library, 'data-state="failed"');
        assert.include(pages.groups, '1 group');
      });
    },
    CASE_LIMIT,
  );
});
