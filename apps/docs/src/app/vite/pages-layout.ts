import { Effect, FileSystem, Path } from 'effect';

/**
 * Lays the browser build out as GitHub Pages serves it, in `<buildDirectory>/pages/`. React Router writes the
 * prerendered pages below a folder named after the base path (`client/flux-person-compose-studio/`), the assets beside
 * that folder and the page that answers any other path in the browser as `client/index.html`; Pages serves the
 * uploaded folder itself under the base path and answers a path with no file with `404.html`. So the pages move to the
 * top, the assets join them and the fallback page becomes `404.html`.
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
});
