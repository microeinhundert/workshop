import { Effect, FileSystem } from 'effect';

import { sitePath } from '#src/shared/lib/package-paths.ts';

/**
 * Where the Site's dev server persists its local R2 bucket and D1 database by default, below the Site's root: the
 * folder `npm run dev` of the Site uses, and `serve` with it.
 */
const SITE_STATE_DIRECTORY = '.cloudflare/state';

/**
 * The prefix of the name of a run's own state folder, in the system's temporary folder.
 */
const FRESH_STATE_PREFIX = 'studio-site-state-';

/**
 * Where `serve` keeps the dev server's optimized dependencies, below the Site's root: a folder apart from Vite's
 * default `node_modules/.vite`, so a `vp test` or `npm run dev` of the Site at the same time that re-optimizes its own
 * does not delete the files `serve` loads.
 */
const SITE_CACHE_DIRECTORY = 'node_modules/.vite-browser-tests';

/**
 * The prefix of the name of a run's own dependency cache, in the system's temporary folder.
 */
const FRESH_CACHE_PREFIX = 'studio-site-cache-';

/**
 * The state folder `serve` keeps the Site's local storage in: the Site's own, shared with `npm run dev`, so the users,
 * keys and generations of one session are there in the next.
 */
export const sharedSiteState = sitePath(SITE_STATE_DIRECTORY);

/**
 * An empty state folder of the calling run's own, removed when its scope closes. Every run that measures or seeds the
 * Site keeps its local storage in one, so a run beside it (a `verify` while this package's tests run, or the Site's
 * `npm run dev`) never opens the same database.
 */
export const freshSiteState = FileSystem.FileSystem.use((fileSystem) => {
  return fileSystem.makeTempDirectoryScoped({
    prefix: FRESH_STATE_PREFIX,
  });
});

/**
 * The dependency cache `serve` keeps the dev server's optimized dependencies in, kept from one `serve` to the next so
 * it does not optimize them again.
 */
export const sharedSiteCache = sitePath(SITE_CACHE_DIRECTORY);

/**
 * An empty dependency cache of the calling run's own, removed when its scope closes. Vite keeps no lock on its cache
 * folder: a dev server that re-optimizes its dependencies replaces the folder's files, which another dev server
 * sharing it still loads, so every run that measures or seeds the Site optimizes into a folder of its own.
 */
export const freshSiteCache = FileSystem.FileSystem.use((fileSystem) => {
  return fileSystem.makeTempDirectoryScoped({
    prefix: FRESH_CACHE_PREFIX,
  });
});

/**
 * Empties the shared state folder, so the next `serve` begins without users, keys or generations. The dev server must
 * not be running.
 */
export const emptySiteState = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const state = yield* sharedSiteState;

  yield* fileSystem.remove(state, {
    force: true,
    recursive: true,
  });
});
