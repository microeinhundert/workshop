import { Effect, Function, Option, SubscriptionRef, type SynchronizedRef } from 'effect';

import { findNewPlace, findPlaceFault } from '#src/features/app-update/api/app-place.ts';
import type { AppProgress } from '#src/features/app-update/model/app-progress.ts';
import type { AppUpdateSettings } from '#src/features/app-update/model/app-update-settings.ts';
import type { StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { tellApp } from '#src/features/install/lib/crash-guard.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';

/**
 * An app that can be updated: it knows where it is and where newer Versions come from.
 */
export interface UpdatableApp {
  readonly bundle: string;
  /**
   * Whether another app opens as soon as this one quits: the Version that is ready in its place, or a copy of the app
   * where that one can be replaced. Whoever changes which one is ready holds it, so that the one that is about to is
   * never taken away for a newer one, and nothing begins twice.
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
 * Has the app quit, since another one opens as soon as it has. Run it where nothing interrupts it: whoever asked for
 * the other one may be gone, and that one opens only if this one quits in time.
 */
export const quitFor = ({ settings }: UpdatableApp) => {
  return tellApp(() => {
    return settings.quit;
  });
};

/**
 * Looks at why the app cannot be replaced where it is, and at where it could be, and shows both.
 */
export const lookAtPlace = Effect.fnUntraced(function* (updatable: UpdatableApp) {
  const { bundle, settings } = updatable;
  const fault = yield* findPlaceFault(bundle, settings.folder);

  const newPlace = yield* Option.match(Option.flatMap(fault, Function.constant(settings.applications)), {
    onNone: Function.constant(Effect.succeedNone),
    onSome: (applications) => {
      return findNewPlace(bundle, settings.folder, applications);
    },
  });

  const found: Pick<AppProgress, 'fault' | 'newPlace'> = {
    fault,
    newPlace,
  };

  yield* show(updatable, found);

  return found;
});

/**
 * Looks at whether the app can be replaced where it is, and shows why not.
 */
export const canReplace = Effect.fnUntraced(function* (updatable: UpdatableApp) {
  const { fault } = yield* lookAtPlace(updatable);

  return Option.isNone(fault);
});
