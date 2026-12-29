import { Effect, Equal, Option, type Queue, type Ref, Struct, SubscriptionRef, Tuple } from 'effect';

import { tellApp } from '#src/features/install/lib/crash-guard.ts';
import type { InstallSettings } from '#src/features/install/model/install-settings.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { UpdateState } from '#src/features/install/model/update-state.ts';
import { newlyRefused, type VersionHistory } from '#src/features/install/model/version-history.ts';
import type { InstalledVersion } from '#src/features/install/model/version-install.ts';
import { nextOf, type VersionLibrary, withArrived, withInstalled } from '#src/features/install/model/version-library.ts';
import type { Version, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * What the attempts to install and to update, and the starts of what is installed share with those who follow them.
 */
export interface Installation {
  /**
   * The highest number of a Version list that was accepted since the installation
   * was opened, 0 before the first. The disk has the one of every opening.
   */
  readonly acceptedSequence: Ref.Ref<number>;
  /**
   * Keeps what is known of the Versions on the disk, and says whether it could.
   */
  readonly keep: (history: VersionHistory) => Effect.Effect<boolean>;
  readonly library: SubscriptionRef.SubscriptionRef<VersionLibrary>;
  readonly onRefused: InstallSettings<Version>['onRefused'];
  /**
   * The attempts to install that were asked for and have not begun.
   */
  readonly retries: Queue.Queue<void>;
  readonly state: SubscriptionRef.SubscriptionRef<InstallState>;
  /**
   * The Versions that were said to work, for whoever removes what nothing needs any more.
   */
  readonly worked: Queue.Queue<VersionNumber>;
}

/**
 * Tells which Version starts next.
 */
const tellInstalled = ({ state }: Installation, { version }: InstalledVersion) => {
  return SubscriptionRef.set(
    state,
    InstallState.cases.Installed.make({
      version,
    }),
  );
};

/**
 * Keeps what a change of the library makes known of its Versions, and tells the
 * app which of them it refuses. What is on the disk already is not written again.
 */
const keepChange = Effect.fnUntraced(function* (installation: Installation, before: VersionLibrary, after: VersionLibrary) {
  if (before.isHistoryKept && after.history === before.history) {
    return true;
  }

  const isKept = yield* installation.keep(after.history);

  yield* Effect.forEach(
    newlyRefused(before.history, after.history),
    (version) => {
      return tellApp(() => {
        return installation.onRefused(version);
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return isKept;
});

/**
 * Tells which Version starts next where a change of the library puts another in the place of the one before it.
 */
const tellChange = (installation: Installation, before: VersionLibrary, after: VersionLibrary) => {
  const next = nextOf(after);

  if (Option.isNone(nextOf(before)) || Option.isNone(next) || Equal.equals(nextOf(before), next)) {
    return Effect.void;
  }

  return tellInstalled(installation, next.value);
};

/**
 * Changes the library, and gives it as it is from then on. What becomes known of a Version is on the disk before the
 * change is seen, and whoever hears of the change finds the Version that starts next told already.
 */
export const changeLibrary = (installation: Installation, change: (library: VersionLibrary) => VersionLibrary) => {
  return SubscriptionRef.modifyEffect(
    installation.library,
    Effect.fnUntraced(function* (before) {
      const changed = change(before);

      const after: VersionLibrary = {
        ...changed,
        isHistoryKept: yield* keepChange(installation, before, changed),
      };

      yield* tellChange(installation, before, after);

      return Tuple.make(after, after);
    }),
  ).pipe(Effect.uninterruptible);
};

/**
 * Shows the installed Versions, of which there is one at least.
 * The next one can be started before anyone is told of it.
 */
export const showInstalled = Effect.fnUntraced(function* (installation: Installation, installed: readonly InstalledVersion[]) {
  const library = yield* changeLibrary(installation, (before) => {
    return withInstalled(before, installed);
  });

  yield* Effect.transposeOption(
    Option.map(nextOf(library), (next) => {
      return tellInstalled(installation, next);
    }),
  );
}, Effect.uninterruptible);

/**
 * Shows a newer Version as ready. Whoever hears of that finds it told as the next one already.
 */
export const showReady = (installation: Installation, version: InstalledVersion) => {
  return changeLibrary(installation, (library) => {
    return withArrived(library, version);
  });
};

/**
 * Shows what an update does now, none where it does nothing.
 */
export const showStep = ({ library }: Installation, step: VersionLibrary['step']) => {
  return SubscriptionRef.update(
    library,
    Struct.assign({
      step,
    }),
  );
};

/**
 * Shows that an update does nothing now and waits for no room.
 */
export const showRest = ({ library }: Installation) => {
  return SubscriptionRef.update(
    library,
    Struct.assign({
      lack: Option.none(),
      step: Option.none(),
    }),
  );
};

/**
 * Shows how many bytes a newer Version lacks on the disk.
 */
export const showLack = ({ library }: Installation, version: VersionNumber, missing: number) => {
  return SubscriptionRef.update(
    library,
    Struct.assign({
      lack: Option.some(
        UpdateState.cases.WaitingForRoom.make({
          missing,
          version,
        }),
      ),
    }),
  );
};
