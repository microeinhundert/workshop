/**
 * What a build writes into the Launcher.
 */
interface ImportMetaEnv {
  /**
   * The variables that say where the Stage and newer Launchers are downloaded from
   * and where reports go, by their names, without those the build had no value for.
   */
  readonly LAUNCHER_SETTINGS: { readonly [Name in string]: string };
}
