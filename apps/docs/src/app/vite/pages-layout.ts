import { Effect, FileSystem, Path, pipe, String } from 'effect';

/**
 * The extension of the data React Router writes beside each path it prerenders, which a navigation in the browser loads
 * in place of the page.
 */
const DATA_EXTENSION = '.data';

/**
 * The data files below `pages` that lie beside a file rather than a page. React Router writes data for every path it
 * prerenders, the resource routes too (`llms.txt.data`, `api/search.data`, `markdown/<page URL>.md.data`), but a
 * navigation only ever loads a page's, which lies beside the page's folder (`docs.data` beside `docs/`).
 */
const resourceData = Effect.fn('resourceData')(function* (pages: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const found = yield* fileSystem.glob(`**/*${DATA_EXTENSION}`, {
    root: pages,
  });

  return yield* Effect.filter(
    found,
    (data) => {
      return fileSystem.stat(path.join(pages, pipe(data, String.slice(0, -DATA_EXTENSION.length)))).pipe(
        Effect.map((info) => {
          return info.type === 'File';
        }),
        Effect.catchReasons('PlatformError', {
          NotFound: () => {
            return Effect.succeed(false);
          },
          PermissionDenied: () => {
            return Effect.succeed(false);
          },
        }),
        Effect.orDie,
      );
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Lays the browser build out as GitHub Pages serves it, in `<buildDirectory>/pages/`. React Router writes the
 * prerendered pages below a folder named after the base path (`client/<base path>/<project>/`), the assets beside
 * that folder and the page that answers any other path in the browser as `client/index.html`; Pages serves the
 * uploaded folder itself under the base path and answers a path with no file with `404.html`. So the pages move to the
 * top, the assets join them, the fallback page becomes `404.html`, and the data no navigation loads, beside the files
 * of the resource routes, stays out.
 */
export const layOutForPages = Effect.fn('layOutForPages')(function* (buildDirectory: string, base: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const client = path.join(buildDirectory, 'client');
  const pages = path.join(buildDirectory, 'pages');

  yield* fileSystem.remove(pages, {
    force: true,
    recursive: true,
  });
  yield* fileSystem.copy(path.join(client, base), pages);
  yield* fileSystem.copy(path.join(client, 'assets'), path.join(pages, 'assets'));
  yield* fileSystem.copyFile(path.join(client, 'index.html'), path.join(pages, '404.html'));

  const stray = yield* resourceData(pages);

  yield* Effect.forEach(
    stray,
    (data) => {
      return fileSystem.remove(path.join(pages, data));
    },
    {
      concurrency: 'unbounded',
    },
  );
});
