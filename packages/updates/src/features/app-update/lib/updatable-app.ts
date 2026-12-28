import { Effect, Option, SubscriptionRef, type SynchronizedRef } from 'effect';

import { findPlaceFault } from '#src/features/app-update/api/app-place.ts';
import type { AppProgress } from '#src/features/app-update/model/app-progress.ts';
import type { AppUpdateSettings } from '#src/features/app-update/model/app-update-settings.ts';
import type { StoredProduct } from '#src/features/install/api/installed-versions.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';

/**
 * An app that can be updated: it knows where it is and where newer Versions come from.
 */
export interface UpdatableApp {
  readonly bundle: string;
  /**
   * Whether the Version that is ready takes the place of the app as soon as it quits. Whoever changes which one is
   * ready holds it, so that the one that is about to is never taken away for a newer one.
   */
  readonly isLeaving: SynchronizedRef.SynchronizedRef<boolean>;
  readonly progress: SubscriptionRef.SubscriptionRef<AppProgress>;
  readonly settings: AppUpdateSettings;
  readonly source: VersionSource;
  readonly stored: StoredProduct<MacAppVersion>;
}

/**
 * Changes a part of what is known of an update.
 */
export const show = ({ progress }: UpdatableApp, change: Partial<AppProgress>) => {
  return SubscriptionRef.update(progress, (known): AppProgress => {
    return {
      ...known,
      ...change,
    };
  });
};

/**
 * Looks at whether the app can be replaced where it is, and shows why not.
 */
export const canReplace = Effect.fnUntraced(function* (updatable: UpdatableApp) {
  const fault = yield* findPlaceFault(updatable.bundle, updatable.settings.folder);

  yield* show(updatable, {
    fault,
  });

  return Option.isNone(fault);
});
