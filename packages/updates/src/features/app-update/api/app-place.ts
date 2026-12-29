import { Effect, FileSystem, Match, Option, Path, type PlatformError, Schema, String } from 'effect';

import { isWithin } from '#src/features/app-update/api/bundle-moves.ts';
import type { ApplicationsFolders } from '#src/features/app-update/model/app-update-settings.ts';
import type { ApplicationsPlace, PlaceFault } from '#src/features/app-update/model/app-update-state.ts';
import { orUnusable } from '#src/features/install/api/library-folders.ts';

/**
 * The folder macOS opens an app from that was downloaded and never moved, somewhere among the temporary ones.
 */
const TRANSLOCATION = '/AppTranslocation/';

/**
 * How Node names the refusal of a volume that takes no changes, which Effect knows no kind of failure for.
 */
const ReadOnlyVolume = Schema.Struct({
  code: Schema.Literal('EROFS'),
});

/**
 * Whether a path may be written to: none where it may, and otherwise why not. That it could not be asked is a failure.
 */
const writingFault = Effect.fnUntraced(function* (place: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem
    .access(place, {
      writable: true,
    })
    .pipe(
      Effect.as(Option.none<PlaceFault>()),
      Effect.catchTag('PlatformError', (error) => {
        return Match.value(error.reason).pipe(
          Match.tag('PermissionDenied', () => {
            return Effect.succeedSome<PlaceFault>('unwritable');
          }),
          Match.when(
            {
              cause: Schema.is(ReadOnlyVolume),
            },
            () => {
              return Effect.succeedSome<PlaceFault>('read-only');
            },
          ),
          Match.orElse((): Effect.Effect<Option.Option<PlaceFault>, PlatformError.PlatformError> => {
            return Effect.fail(error);
          }),
        );
      }),
    );
});

/**
 * Whether an app, or a folder one is to be in, is on another volume than the folder its newer Versions are kept in,
 * which is made where there is none.
 */
const volumeFault = Effect.fnUntraced(function* (place: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });

  const [there, kept] = yield* Effect.all([fileSystem.stat(place), fileSystem.stat(folder)], {
    concurrency: 'unbounded',
  });

  if (there.dev === kept.dev) {
    return Option.none<PlaceFault>();
  }

  return Option.some<PlaceFault>('other-volume');
});

/**
 * Whether an app may be moved out of its folder and another one in: none where it may, and otherwise why not. An app is
 * replaced by moving the old folder aside and the new one in, so both the folder and the one it is in are asked. A
 * volume that takes no changes says so of either, and is told of before the account: no other account could write
 * there.
 */
const movingFault = Effect.fnUntraced(function* (bundle: string) {
  const path = yield* Path.Path;
  const parent = yield* writingFault(path.dirname(bundle));

  if (Option.isSome(parent)) {
    return parent;
  }

  return yield* writingFault(bundle);
});

/**
 * Looks at why a newer Version could not take the place of an app where it is, none where it could.
 */
export const findPlaceFault = Effect.fn('findPlaceFault')(function* (bundle: string, folder: string) {
  const isKept = yield* isWithin(bundle, folder);

  if (isKept || String.includes(bundle, TRANSLOCATION)) {
    return Option.some<PlaceFault>('translocated');
  }

  const fault = yield* movingFault(bundle);

  if (Option.isSome(fault)) {
    return fault;
  }

  return yield* volumeFault(bundle, folder);
}, orUnusable);

/**
 * The folders of apps in the order an app moves to them: whoever may change the one of the Mac looks for an app there.
 */
const PLACES: readonly ApplicationsPlace[] = ['shared', 'home'];

/**
 * Whether an app could be replaced in a folder of apps. One that is not there yet is made as the app moves, so the
 * folder it would lie in is asked in its place.
 */
const takesApps = Effect.fnUntraced(function* (applications: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const isThere = yield* fileSystem.exists(applications);
  const changed = isThere ? applications : path.dirname(applications);
  const fault = yield* writingFault(changed);

  if (Option.isSome(fault)) {
    return false;
  }

  return yield* Effect.map(volumeFault(changed, folder), Option.isNone);
});

/**
 * Looks for the folder of apps in which an app could be replaced that cannot where it is. There is none for an app that
 * lies in one of them already: what is in its way there, another place would not change.
 */
export const findNewPlace = Effect.fn('findNewPlace')(function* (bundle: string, folder: string, applications: ApplicationsFolders) {
  const present = yield* Effect.findFirst(PLACES, (place) => {
    return isWithin(bundle, applications[place]);
  });

  if (Option.isSome(present)) {
    return Option.none<ApplicationsPlace>();
  }

  return yield* Effect.findFirst(PLACES, (place) => {
    return takesApps(applications[place], folder);
  });
}, orUnusable);
