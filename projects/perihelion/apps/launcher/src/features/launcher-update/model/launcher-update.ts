import type { AppUpdate } from '@microeinhundert/updates';
import { Context, type Effect } from 'effect';

import type { LauncherNotMoved, LauncherNotReplaced, LauncherPlaceTaken } from '#src/features/launcher-update/model/launcher-update-failures.ts';

/**
 * How the Launcher keeps itself current, and what a person can do about it.
 */
interface LauncherUpdating extends Pick<AppUpdate, 'changes' | 'hasMoved'> {
  /**
   * Moves the Launcher to the Applications folder its state names, where it can update itself. This one quits for it,
   * and the moved one opens by itself. A Stage that runs is closed first. The Launcher stays open where it fails.
   */
  readonly move: Effect.Effect<void, LauncherNotMoved | LauncherPlaceTaken>;
  /**
   * Is told that the page has answered, as often as it does: a newer Launcher in the place of the old one has shown
   * then that it works. Where it did so too late, the old one is put back and this one quits.
   */
  readonly pageAnswered: Effect.Effect<void>;
  /**
   * Has the newer Launcher that is ready take the place of this one, which quits for it, and the newer one opens by
   * itself. A Stage that runs is closed first. The Launcher stays open where it fails.
   */
  readonly restart: Effect.Effect<void, LauncherNotReplaced>;
}

/**
 * Keeps the Launcher current: a layer of it looks for a newer Launcher and gets it ready beside the one that runs, for
 * as long as its scope is open.
 */
export class LauncherUpdate extends Context.Service<LauncherUpdate, LauncherUpdating>()('@microeinhundert/perihelion-launcher/features/launcher-update/model/launcher-update/LauncherUpdate') {}
