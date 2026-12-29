import { Context, type Effect } from 'effect';

/**
 * Quits the Launcher as its menu does: a Stage that runs is closed with it, and nothing of the Launcher's is cut off.
 * It ends as the quit has begun.
 */
export class LauncherQuit extends Context.Service<LauncherQuit, Effect.Effect<void>>()('@microeinhundert/perihelion-launcher/features/launcher-update/model/launcher-quit/LauncherQuit') {}
