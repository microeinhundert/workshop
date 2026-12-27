/**
 * What a build writes into the Launcher.
 */
interface ImportMetaEnv {
  /**
   * The variables that say where the Stage is downloaded from, by their names, empty where the build had none.
   */
  readonly STAGE_SOURCE: { readonly [Name in string]: string };
}
