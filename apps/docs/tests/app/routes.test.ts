import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path } from 'effect';

import ROUTES from '#src/app/routes.ts';

layer(NodeServices.layer)('The route table', (it) => {
  it.effect('routes the landing page, the docs, the search index, the sitemap, the social card, the files for agents and every other path, each to a module that exists', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const routes = yield* Effect.promise(() => {
        return Promise.resolve(ROUTES);
      });

      const modulesExist = yield* Effect.forEach(
        routes,
        (route) => {
          return fileSystem.exists(path.join(import.meta.dirname, '..', '..', 'src', 'app', route.file));
        },
        {
          concurrency: 'unbounded',
        },
      );

      assert.deepStrictEqual(
        Array.map(routes, (route) => {
          return route.path;
        }),
        [undefined, 'docs/*', 'api/search', 'sitemap.xml', 'social-card.png', 'llms.txt', 'llms-full.txt', 'markdown/*', '*'],
      );
      assert.deepStrictEqual(modulesExist, Array.replicate(true, 9));
    });
  });
});
