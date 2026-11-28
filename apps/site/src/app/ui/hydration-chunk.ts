import { Effect, Option } from 'effect';

import { HydrationChunkUnavailable } from '#src/app/ui/hydration-chunk-unavailable.ts';
import { ReloadMarkUnavailable } from '#src/app/ui/reload-mark-unavailable.ts';

/**
 * The session storage key that marks the reload made for a chunk that failed to load, so a chunk that fails again
 * after it does not reload the page in a loop.
 */
const RELOAD_MARK = 'studio:chunk-reload';

/**
 * Runs one access to the session storage, failing with {@link ReloadMarkUnavailable} when the browser refuses it.
 */
const accessStorage = <Value>(access: () => Value) => {
  return Effect.try({
    catch: (cause) => {
      return ReloadMarkUnavailable.make({
        cause,
        message: 'Studio could not read or write its reload mark',
      });
    },
    try: access,
  });
};

/**
 * Whether this session already reloaded for a chunk that failed to load. Storage that cannot be read counts as
 * marked, since a reload it cannot record could repeat without end.
 */
const isReloadMarked = (storage: Storage) => {
  return accessStorage(() => {
    return storage.getItem(RELOAD_MARK);
  }).pipe(
    Effect.map((mark) => {
      return Option.isSome(Option.fromNullishOr(mark));
    }),
    Effect.orElseSucceed(() => {
      return true;
    }),
  );
};

/**
 * Reloads the page once for a chunk that failed to load, marking the reload first; a session that already reloaded,
 * or whose mark cannot be written, keeps the page as it is.
 */
const reloadOnce = Effect.fnUntraced(function* (storage: Storage, reload: () => void) {
  if (yield* isReloadMarked(storage)) {
    return;
  }

  yield* accessStorage(() => {
    storage.setItem(RELOAD_MARK, 'reloaded');
  }).pipe(
    Effect.andThen(
      Effect.sync(() => {
        reload();
      }),
    ),
    Effect.ignore,
  );
});

/**
 * Clears the reload mark once a chunk loaded, so a chunk retired by a later deploy may reload the page again.
 */
const clearReloadMark = (storage: Storage) => {
  return accessStorage(() => {
    storage.removeItem(RELOAD_MARK);
  }).pipe(Effect.ignore);
};

/**
 * Loads the chunk that hydrates the page by its dynamic import, failing with {@link HydrationChunkUnavailable} when the import
 * rejects. The first failure of a session reloads the page, as the Effect UI guide advises for a chunk the browser may
 * keep failing; the reload is marked in `storage`, so a chunk that fails again after it does not reload in a loop.
 */
export const loadHydrationChunk = <Module>(importChunk: () => Promise<Module>, storage: Storage, reload: () => void) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return HydrationChunkUnavailable.make({
        cause,
        message: 'Studio could not load the code that updates the page',
      });
    },
    try: importChunk,
  }).pipe(
    Effect.tap(() => {
      return clearReloadMark(storage);
    }),
    Effect.tapError(() => {
      return reloadOnce(storage, reload);
    }),
  );
};
