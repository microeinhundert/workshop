import { Context } from 'effect';

/**
 * The path of a folder.
 */
type FolderPath = string;

/**
 * The folder the Launcher keeps its own files in, which the system gives each app.
 */
export class LauncherFolder extends Context.Service<LauncherFolder, FolderPath>()('@microeinhundert/perihelion-launcher/shared/model/launcher-folder/LauncherFolder') {}
