import type { Effect, Option, Stream } from 'effect';

import type { InstallState } from '#src/features/install/model/install-state.ts';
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
 * Gets a product onto this machine, whichever product it is.
 */
export interface VersionInstall {
  /**
   * How far it is, now and from now on.
   */
  readonly changes: Stream.Stream<InstallState>;
  /**
   * The Version that is installed, none while there is none.
   */
  readonly installed: Effect.Effect<Option.Option<InstalledVersion>>;
  /**
   * Begins again after a failure. It does nothing while an attempt runs or once a Version is installed.
   */
  readonly retry: Effect.Effect<void>;
}
