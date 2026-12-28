/**
 * What a kit tells the freshness guard about its bundle: what the build bundles and where it writes it, so the guard
 * can tell by content whether `dist/` is current.
 */
export interface BundleConfig {
  /**
   * What to do about a bundle that is missing or built from other sources, as the tests that stop on it end their
   * message.
   */
  readonly buildAdvice: string;
  /**
   * The workspace packages the build bundles into the kit, by name: devDependencies, which `vp pack` bundles. The
   * `src/` of each is hashed with the kit's own sources.
   */
  readonly bundledWorkspaces: readonly string[];
  /**
   * The bundle's entry, relative to the package, which the bundled-bin tests run.
   */
  readonly entry: string;
  /**
   * The variable that keeps `ensureBuilt` from building: a run with it set to `true` builds nothing, and the tests that
   * need the bundle stop on one that is not current.
   */
  readonly noBuildVariable: string;
  /**
   * What the build bundles of the package itself, relative to the package: its sources, the configuration of the build
   * and whatever else the bundle is built from.
   */
  readonly ownSources: readonly string[];
}
