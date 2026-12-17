import { Effect, FileSystem, Path } from 'effect';

import { bundledSources, SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/source-hashes.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

/**
 * The build whose sources are recorded: the package, the folder the build writes its bundle into and what the kit
 * bundles.
 */
export interface RecordedBuild {
  /**
   * What the kit tells the guard about its bundle: the sources the hashes are taken of.
   */
  readonly config: BundleConfig;
  /**
   * The folder the bundle is written into, which gets the hashes beside it.
   */
  readonly folder: string;
  /**
   * The package the build runs in.
   */
  readonly packageRoot: string;
}

/**
 * Runs a bundling step and records beside its bundle the hashes of the sources as they were before it started, so the
 * bundled-bin tests can tell by content whether `dist/` is current. The hashes are read first and written last: a
 * source saved while the step runs may be bundled in its earlier text, and with the earlier hash on record the next
 * check finds the bundle stale and rebuilds, where hashes read after the step would call that bundle current.
 */
export const withRecordedSources = Effect.fn('withRecordedSources')(function* <Value, Failure, Services>({ config, folder, packageRoot }: RecordedBuild, build: Effect.Effect<Value, Failure, Services>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const sources = yield* bundledSources(packageRoot, config);
  const hashes = yield* sourceHashes(packageRoot, sources);
  const built = yield* build;

  yield* fileSystem.writeFileString(path.join(folder, path.basename(SOURCE_HASHES_FILE)), hashes);

  return built;
});
