import { Effect, FileSystem } from 'effect';

import { sitePath } from '#src/shared/lib/package-paths.ts';

/**
 * Where the Site's dev server persists its local R2 bucket and D1 database by default, below the Site's root: the
 * folder `npm run dev` of the Site uses, and `serve` with it.
 */
const SITE_STATE_DIRECTORY = '.wrangler/state';

/**
 * The prefix of the name of a run's own state folder, in the system's temporary folder.
 */
const FRESH_STATE_PREFIX = 'studio-site-state-';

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
