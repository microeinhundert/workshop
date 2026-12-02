import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, pipe, Record, Result, String } from 'effect';
import { Url } from 'effect/http';

import { studioEndpoints } from '#src/app/http/studio-route.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The module that registers the Worker's page endpoints, relative to the Site.
 */
const PAGES_CONTROLLER = 'src/app/http/pages-controller.ts';

/**
 * The templates of every page route of `StudioRoute` but its catch-all, which the Worker answers as a 404.
 */
const PAGE_PATHS = Array.filterMap(Record.toEntries(StudioRoute.routes), ([route, { path }]) => {
  if (route === StudioRoute.catchAll) {
    return Result.failVoid;
  }

  return Result.succeed(path);
});

/**
 * The templates the Worker serves a page at: its page endpoints, and the form action that answers a reload of the
 * connection page.
 */
const SERVED_PATHS = Array.map([...Record.values(studioEndpoints.pages), studioEndpoints.forms.connectReload], ({ route }) => {
  return route.path;
});

layer(NodeServices.layer)('Page routes', (it) => {
  it.effect.each(
    Array.map(PAGE_PATHS, (path) => {
      return {
        path,
      };
    }),
  )('serves the page route $path on a direct load', ({ path }) => {
    return Effect.sync(() => {
      assert.include(SERVED_PATHS, path, `the page route ${path} of StudioRoute has no Worker page endpoint: add it to studioEndpoints.pages and pageRoutes, or a direct load and a shared link answer 404`);
    });
  });

  it.effect('registers every page endpoint in the pages controller', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const url = yield* Effect.fromResult(Url.fromString('../..', import.meta.url));
      const site = yield* path.fromFileUrl(url);
      const source = yield* fileSystem.readFileString(path.resolve(site, PAGES_CONTROLLER));

      Array.forEach(Record.keys(studioEndpoints.pages), (name) => {
        assert.isTrue(pipe(source, String.includes(`pageRoute(studioEndpoints.pages.${name})`)), `pageRoutes does not register studioEndpoints.pages.${name}`);
      });
    });
  });
});
