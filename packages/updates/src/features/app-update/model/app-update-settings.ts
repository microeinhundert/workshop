import type { Effect, Option } from 'effect';

import type { AppOpening } from '#src/features/app-update/model/app-start.ts';
import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import type { MacAppProduct } from '#src/features/version-list/model/mac-app.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { Platform, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * The app that runs, as only it knows itself.
 */
export interface RunningApp {
  /**
   * The path of the app's folder, such as `/Applications/Viewer.app`, none where the program that runs lies in no app
   * of its own, as one that a developer starts does.
   */
  readonly bundle: Option.Option<string>;
  readonly platform: Platform;
  /**
   * The number of the macOS it runs on, such as `15.7.2`.
   */
  readonly system: string;
  readonly version: VersionNumber;
}

/**
 * What the update of an app is told by the app.
 */
export interface AppUpdateSettings {
  readonly app: RunningApp;
  /**
   * Runs the fetching of a newer Version up to the unpacked and checked one, as a trace of the app's own does. It is
   * run as it is where the app has none, and nothing runs around a look that finds none.
   */
  readonly aroundFetch?: <Success, Failure, Requirements>(fetch: Effect.Effect<Success, Failure, Requirements>) => Effect.Effect<Success, Failure, Requirements>;
  /**
   * The folder the newer Versions are kept in until one takes the place of the app, which is this update's alone.
   */
  readonly folder: string;
  /**
   * Hears of each failure, for the app's log: no state shows one.
   */
  readonly onFailed: (failure: InstallFailure) => Effect.Effect<void>;
  /**
   * What `startApp` has given of the start of the app.
   */
  readonly opening: AppOpening;
  readonly product: MacAppProduct;
  /**
   * Where newer Versions of the app are downloaded from, none where it was built without a source: it then asks for
   * none.
   */
  readonly source: Option.Option<VersionSource>;
}
