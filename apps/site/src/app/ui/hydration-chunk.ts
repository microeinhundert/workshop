import { Effect, Function, Option } from 'effect';

import { HydrationChunkUnavailable } from '#src/app/ui/hydration-chunk-unavailable.ts';
import { ReloadMarkUnavailable } from '#src/app/ui/reload-mark-unavailable.ts';
import { ignoreLogged, logFailure } from '#src/shared/lib/logged-failures.ts';

/**
 * The session storage key that marks the reload made for a chunk that failed to load, so a chunk that fails again
 * after it does not reload the page in a loop.
 */
const RELOAD_MARK = 'studio:chunk-reload';

/**
 * Reads the session storage when an access needs it: a browser that blocks site data throws from the `sessionStorage`
 * getter itself, so the storage is only reached inside {@link accessStorage}.
 */
type StorageAccess = () => Storage;

/**
 * The message of the failure of an access to the reload mark.
 */
const MARK_UNAVAILABLE_MESSAGE = 'Studio could not read or write its reload mark';

/**
 * The event a failed access to the reload mark logs, so the console says why a failed chunk did not reload the page.
 */
const MARK_UNAVAILABLE_EVENT = 'reload_mark_unavailable';

/**
 * Logs a failed access to the reload mark as a warning, with the failure's tag.
 */
const logUnavailable = logFailure(Effect.logWarning(MARK_UNAVAILABLE_EVENT));

/**
 * Drops the failure of an access to the reload mark once it is logged as a warning.
 */
const ignoreUnavailable = ignoreLogged(Effect.logWarning(MARK_UNAVAILABLE_EVENT));

/**
 * Runs one access to the session storage, failing with {@link ReloadMarkUnavailable} when the browser refuses the
 * storage or the access.
 */
const accessStorage = <Value>(storage: StorageAccess, access: (store: Storage) => Value) => {
  return Effect.try({
    catch: (cause) => {
      return ReloadMarkUnavailable.make({
        cause,
        message: MARK_UNAVAILABLE_MESSAGE,
      });
    },
    try: () => {
      return access(storage());
    },
  });
};

/**
 * Whether this session already reloaded for a chunk that failed to load. Storage that cannot be read counts as
 * marked, since a reload it cannot record could repeat without end.
 */
const isReloadMarked = (storage: StorageAccess) => {
  return accessStorage(storage, (store) => {
    return store.getItem(RELOAD_MARK);
  }).pipe(
    Effect.map((mark) => {
      return Option.isSome(Option.fromNullishOr(mark));
    }),
    Effect.tapError(logUnavailable),
    Effect.orElseSucceed(Function.constTrue),
  );
};

/**
 * Reloads the page once for a chunk that failed to load, marking the reload first; a session that already reloaded,
 * or whose mark cannot be written, keeps the page as it is.
 */
const reloadOnce = Effect.fnUntraced(function* (storage: StorageAccess, reload: () => void) {
  if (yield* isReloadMarked(storage)) {
    return;
  }

  yield* accessStorage(storage, (store) => {
    store.setItem(RELOAD_MARK, 'reloaded');
  }).pipe(
    Effect.andThen(
      Effect.sync(() => {
        reload();
      }),
    ),
    ignoreUnavailable,
  );
});

/**
 * Clears the reload mark once a chunk loaded, so a chunk retired by a later deploy may reload the page again.
 */
const clearReloadMark = (storage: StorageAccess) => {
  return accessStorage(storage, (store) => {
    store.removeItem(RELOAD_MARK);
  }).pipe(ignoreUnavailable);
};

/**
 * Loads the chunk that hydrates the page by its dynamic import, failing with {@link HydrationChunkUnavailable} when the
 * import rejects. The first failure of a session reloads the page, since the browser may keep failing the chunk; Vite's
 * preload helper rethrows after its `vite:preloadError` event, so this reload stands in for the listener the Effect UI
 * guide advises. The reload is marked in the session storage `storage` reads, so a chunk that fails again after it
 * does not reload in a loop.
 */
export const loadHydrationChunk = <Module>(importChunk: () => Promise<Module>, storage: StorageAccess, reload: () => void) => {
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
