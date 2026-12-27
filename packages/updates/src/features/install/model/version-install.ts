import type { Effect, Option, Stream } from 'effect';

import type { InstallState } from '#src/features/install/model/install-state.ts';
import type { UpdateState } from '#src/features/install/model/update-state.ts';
import type { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * A Version on this machine.
 */
export interface InstalledVersion {
  /**
   * The path of the program that starts it.
   */
  readonly executable: string;
  readonly version: VersionNumber;
}

/**
 * Gets a product onto this machine and keeps it current, whichever product it is.
 */
export interface VersionInstall {
  /**
   * How far the product is from being on this machine, now and from now on. Once a Version is installed it says which
   * one is the newest, and nothing an update does changes it before the newer Version is usable.
   */
  readonly changes: Stream.Stream<InstallState>;
  /**
   * Begins again after a failure. It does nothing while an attempt runs or once a Version is installed.
   */
  readonly retry: Effect.Effect<void>;
  /**
   * The newest installed Version, for whoever starts it now, and none while there is none. An update that was ready is
   * in use from then on, so nobody runs this who starts nothing. The Version that was taken before keeps its folder.
   */
  readonly takeNewest: Effect.Effect<Option.Option<InstalledVersion>>;
  /**
   * How far a newer Version is, now and from now on.
   */
  readonly updates: Stream.Stream<UpdateState>;
}
