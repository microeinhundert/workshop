/**
 * An archive of Sentry's plugin for Unreal: where it is, and by what it is known to be the one the workspace means.
 */
export interface PluginArchive {
  readonly address: string;
  /**
   * The SHA-256 of the archive, in hexadecimal digits.
   */
  readonly sha256: string;
  /**
   * How many bytes the archive has.
   */
  readonly size: number;
  readonly version: string;
}

/**
 * The plugin the stage is built with, from its releases on GitHub (MIT). It is built for Unreal 5.8, the newest one its
 * makers name, and compiles against 5.9. This is the one place that names its version and its hash: with another one,
 * the patch beside it has to apply again.
 */
export const SENTRY_PLUGIN: PluginArchive = {
  address: 'https://github.com/getsentry/sentry-unreal/releases/download/1.29.0/sentry-unreal-1.29.0-engine5.8.zip',
  sha256: '87815106f64dcc212603a60a143d0d90f11779bf866db5d3c97af438ea8591fe',
  size: 353_001_253,
  version: '1.29.0',
};

/**
 * The entries of the archive the Mac needs, 9 MB of its 353: the runtime module, Sentry's C++ SDK for the Mac and the
 * license. Left out are the other platforms, the editor's module and the plugin's scripts, which upload debug symbols.
 */
export const KEPT_ENTRIES = ['LICENSE', 'Sentry.uplugin', 'Source/Sentry/*', 'Source/ThirdParty/Mac/Native/*'];
