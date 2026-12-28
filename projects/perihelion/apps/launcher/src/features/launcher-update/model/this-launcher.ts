import type { VersionSource } from '@microeinhundert/updates';
import type { ApplicationsFolders, RunningApp } from '@microeinhundert/updates/mac-app';
import { Context, type Option } from 'effect';

/**
 * What the Launcher that runs knows of itself.
 */
interface LauncherIdentity extends RunningApp {
  /**
   * Where it may move to where it cannot update itself, none where it does not offer to.
   */
  readonly applications: Option.Option<ApplicationsFolders>;
  /**
   * The words it was started with, among which one that has moved finds that it has.
   */
  readonly args: readonly string[];
  /**
   * Where it finds its own newer Versions, none where its build names no place: it then asks for none.
   */
  readonly source: Option.Option<VersionSource>;
}

/**
 * The Launcher that runs.
 */
export class ThisLauncher extends Context.Service<ThisLauncher, LauncherIdentity>()('@microeinhundert/perihelion-launcher/features/launcher-update/model/this-launcher/ThisLauncher') {}
