import { Effect, Option, type Queue, Struct, SubscriptionRef, Tuple } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import type { InstalledVersion } from '#src/features/install/model/version-install.ts';
import type { VersionLibrary } from '#src/features/install/model/version-library.ts';

/**
 * What the attempts to install and to update share with those who follow them.
 */
export interface Installation {
  readonly library: SubscriptionRef.SubscriptionRef<VersionLibrary>;
  /**
   * The attempts to install that were asked for and have not begun.
   */
  readonly retries: Queue.Queue<void>;
  readonly state: SubscriptionRef.SubscriptionRef<InstallState>;
}

/**
 * Puts a Version in the library as the newest one.
 */
const keep = ({ library }: Installation, version: InstalledVersion, isUntaken: boolean) => {
  return SubscriptionRef.update(
    library,
    Struct.assign({
      installed: Option.some(version),
      isUntaken,
      step: Option.none(),
    }),
  );
};

/**
 * Tells which Version is the newest installed one.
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
 * Shows the first Version as installed. It can be taken before anyone is told of it.
 */
export const showInstalled = Effect.fnUntraced(function* (installation: Installation, version: InstalledVersion) {
  yield* keep(installation, version, false);
  yield* tellInstalled(installation, version);
}, Effect.uninterruptible);

/**
 * Shows a newer Version as ready. Whoever hears of that finds it told as the newest one already.
 */
export const showReady = Effect.fnUntraced(function* (installation: Installation, version: InstalledVersion) {
  yield* tellInstalled(installation, version);
  yield* keep(installation, version, true);
}, Effect.uninterruptible);

/**
 * Gives the newest installed Version to whoever starts it. An update that was ready is taken with it.
 */
export const takeNewest = ({ library }: Installation) => {
  return SubscriptionRef.modify(library, (current) => {
    return Tuple.make(current.installed, {
      ...current,
      isUntaken: false,
    });
  });
};
