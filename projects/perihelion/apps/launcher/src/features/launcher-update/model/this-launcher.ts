import type { VersionNumber, VersionSource } from '@microeinhundert/updates';
import { Context, type Option } from 'effect';

/**
 * What the Launcher that runs knows of itself.
 */
interface LauncherIdentity {
  /**
   * Where it finds its own newer Versions, none where its build names no place: it then asks for none.
   */
  readonly source: Option.Option<VersionSource>;
  readonly version: VersionNumber;
}

/**
 * The Launcher that runs.
 */
export class ThisLauncher extends Context.Service<ThisLauncher, LauncherIdentity>()('@microeinhundert/perihelion-launcher/features/launcher-update/model/this-launcher/ThisLauncher') {}
