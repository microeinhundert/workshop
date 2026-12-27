import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer, type Option, Path } from 'effect';
import { Digest } from 'effect/crypto';

import { buildBundle } from '#src/shared/lib/build-bundle.ts';
import { buildIfStale } from '#src/shared/lib/build-if-stale.ts';
import { pack } from '#src/shared/lib/pack.ts';
import type { BuildCommand } from '#src/shared/lib/run-build.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';
import { withBuildFailureReport } from '#src/shared/model/pack-failures.ts';

/**
 * The services a kit's build, `pretest` step and test setup run with: the Node platform and the digest the hashes of
 * the sources are taken with.
 */
export const KIT_SERVICES = Layer.merge(NodeServices.layer, Digest.layerWebCrypto);

/**
 * What the programs of a kit's tooling may ask of their environment.
 */
type KitServices = Layer.Success<typeof KIT_SERVICES>;

/**
 * The check of a kit's own on what its build wrote, which `buildIfStale` and the global setup run beside the hashes.
 */
export type FurtherCheck<Failure> = (root: string) => Effect.Effect<Option.Option<string>, Failure, KitServices>;

/**
 * Runs a kit's tooling program (its build or its `pretest` step) as a process's main program: a failure of a build
 * step is reported once with its fix (`withBuildFailureReport`), a layer that cannot be built is reported too, and
 * Effect's own report stays off.
 */
export const runKitProgram = <Failure>(program: Effect.Effect<unknown, Failure, KitServices>) => {
  program.pipe(
    withBuildFailureReport,
    Effect.provide(withLayerFailureReport(KIT_SERVICES)),
    NodeRuntime.runMain({
      disableErrorReporting: true,
    }),
  );
};

/**
 * A kit's package folder, two folders above its `tooling/pack/` modules.
 */
const packageRootOf = Effect.fnUntraced(function* (toolingFolder: string) {
  const path = yield* Path.Path;

  return path.join(toolingFolder, '..', '..');
});

/**
 * The build of a kit that bundles with `vp pack` alone (`tooling/pack/build.ts`, `npm run build`): `vp pack` and the
 * hashes of the bundled sources (`dist/sources.sha256`, which tell the `pretest` step and the bundled-bin tests by
 * content whether `dist/` is current), written into a folder of their own that replaces `dist/` once both have passed,
 * under the build lock (`buildBundle`). A kit's module is `runPackBuild(import.meta.dirname, BUNDLE)`.
 */
export const runPackBuild = (toolingFolder: string, config: BundleConfig) => {
  runKitProgram(
    Effect.flatMap(packageRootOf(toolingFolder), (packageRoot) => {
      return buildBundle(packageRoot, config, pack);
    }),
  );
};

/**
 * What a kit's `pretest` step is told: the kit's name, the command that builds it and the check of its own on what the
 * build wrote.
 */
export interface KitPretest<Failure = never> {
  readonly build: BuildCommand;
  readonly further?: FurtherCheck<Failure>;
  readonly name: string;
}

/**
 * A kit's `pretest` step (`tooling/pack/build-if-stale.ts`) as a program: `buildIfStale` in the kit's package folder. A
 * kit's module is `runKitProgram(pretestProgram(import.meta.dirname, BUNDLE, { ... }))`, with its own wrapper around
 * the program where it needs one.
 */
export const pretestProgram = <Failure = never>(toolingFolder: string, config: BundleConfig, step: KitPretest<Failure>) => {
  return Effect.flatMap(packageRootOf(toolingFolder), (packageRoot) => {
    return buildIfStale(config, {
      ...step,
      packageRoot,
    });
  });
};
