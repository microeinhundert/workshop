import { Context, type Effect, type Option, type Stream } from 'effect';

import type { InstallState } from '#src/features/install/model/install-state.ts';
import type { VersionNumber } from '#src/features/install/model/version.ts';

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
 * Gets the Stage onto this machine.
 */
interface StageInstallPort {
  /**
   * How far it is, now and from now on.
   */
  readonly changes: Stream.Stream<InstallState>;
  /**
   * The Stage that is installed, none while there is none.
   */
  readonly installed: Effect.Effect<Option.Option<InstalledVersion>>;
  /**
   * Begins again after a failure. It does nothing while an attempt runs or once the Stage is installed.
   */
  readonly retry: Effect.Effect<void>;
}

/**
 * Gets the Stage onto this machine: a layer of it looks for an installed one and downloads one where there is none, for
 * as long as its scope is open.
 */
export class StageInstall extends Context.Service<StageInstall, StageInstallPort>()('@microeinhundert/perihelion-launcher/features/install/model/stage-install/StageInstall') {}
