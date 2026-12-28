import type { AppUpdate } from '@microeinhundert/updates';
import { Context, type Effect } from 'effect';

/**
 * How the Launcher keeps itself current, and what a person can do about it.
 */
interface LauncherUpdating extends AppUpdate {
  /**
   * Quits the Launcher for the newer one that is ready, which stays ready. A Stage that runs is closed first.
   */
  readonly restart: Effect.Effect<void>;
}

/**
 * Keeps the Launcher current: a layer of it looks for a newer Launcher and gets it ready beside the one that runs, for
 * as long as its scope is open.
 */
export class LauncherUpdate extends Context.Service<LauncherUpdate, LauncherUpdating>()('@microeinhundert/perihelion-launcher/features/launcher-update/model/launcher-update/LauncherUpdate') {}
