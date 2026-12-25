/**
 * Where a configuration file counts as lying: at its own path, or at the one it is proposed for.
 */
export interface ConfigPlace {
  /**
   * The path the settings name the configuration by, and from whose folder the paths it declares start.
   */
  readonly path: string;
  /**
   * The configuration it replaces there: `path` itself, or a file of that name in another format. Its own path when it
   * replaces none.
   */
  readonly replaced: string;
}

/**
 * The place of a configuration that counts at its own path.
 */
export const ownPlace = (configFile: string): ConfigPlace => {
  return {
    path: configFile,
    replaced: configFile,
  };
};
