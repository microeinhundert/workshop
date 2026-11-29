import { Effect, FileSystem } from 'effect';

import { sitePath } from '#src/shared/lib/package-paths.ts';

/**
 * Where the Site's dev server persists its local R2 bucket, below the Site's root.
 */
const SITE_STATE_DIRECTORY = '.wrangler/state';

/**
 * Empties the dev server's local storage, so the next start begins without users, keys or generations. The dev
 * server must not be running.
 */
export const emptySiteState = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const state = yield* sitePath(SITE_STATE_DIRECTORY);

  yield* fileSystem.remove(state, {
    force: true,
    recursive: true,
  });
});
