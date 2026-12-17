import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Context, Effect, Layer, Option, Path, Predicate } from 'effect';
import { Digest } from 'effect/crypto';
import type { TestProject } from 'vite-plus/test/node';

import { buildBundle } from '#src/shared/lib/build-bundle.ts';
import { buildIfStale } from '#src/shared/lib/build-if-stale.ts';
import { bundleProblemText, ensureBundle } from '#src/shared/lib/bundle-setup.ts';
import { pack } from '#src/shared/lib/pack.ts';
import type { BuildCommand } from '#src/shared/lib/run-build.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';
import { withBuildFailureReport } from '#src/shared/model/pack-failures.ts';

/**
 * The services a kit's build, `pretest` step and test setup run with: the Node platform and the digest the hashes of
 * the sources are taken with.
 */
const KIT_SERVICES = Layer.merge(NodeServices.layer, Digest.layerWebCrypto);

/**
 * What the programs of a kit's tooling may ask of their environment.
 */
type KitServices = Layer.Success<typeof KIT_SERVICES>;

/**
 * The check of a kit's own on what its build wrote, which `buildIfStale` and the global setup run beside the hashes.
 */
type FurtherCheck<Failure> = (root: string) => Effect.Effect<Option.Option<string>, Failure, KitServices>;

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

/**
 * What a kit's Vitest global setup builds with, where it builds the bundle there: the command and the kit's own check.
 */
export interface GlobalSetupBuild<Failure = never> {
  readonly build?: BuildCommand;
  readonly further?: FurtherCheck<Failure>;
}

/**
 * What the global setup reads of Vitest's project: its root folder, and how it hands the tests a value.
 */
export interface SetupProject extends Pick<TestProject, 'provide'> {
  readonly config: Pick<TestProject['config'], 'root'>;
}

/**
 * The Vitest global setup of a kit whose tests run its bundled bin (`globalSetup` in the package's test settings), run
 * once before the test files load: it builds a bundle that is missing or stale, under the build lock, where the setup
 * is given the build command (so `npx vp test` needs no prior `npm run build` and two runs that start together build
 * once), and hands the tests what is wrong with the bundle, if anything (`staleBundle`, empty when nothing is), so that
 * a run where the build is switched off or failed to leave a current bundle stops on one built from other sources
 * instead of passing or failing against old code. A setup file is `export const setup = bundleGlobalSetup(BUNDLE, {
 * ... })`.
 */
export const bundleGlobalSetup = <Failure = never>(config: BundleConfig, setup: GlobalSetupBuild<Failure> = {}) => {
  /**
   * Builds where the setup builds, then hands the tests what is wrong with the bundle.
   */
  const handed = Effect.fnUntraced(function* (project: SetupProject) {
    const root = project.config.root;

    if (Predicate.isNotUndefined(setup.build)) {
      const build = setup.build;

      yield* Option.match(Option.fromNullishOr(setup.further), {
        onNone: () => {
          return ensureBundle(root, config, {
            build,
          });
        },
        onSome: (further) => {
          return ensureBundle(root, config, {
            build,
            further,
          });
        },
      });
    }

    const problem = yield* bundleProblemText(root, config, setup.further);

    yield* Effect.sync(() => {
      project.provide('staleBundle', problem);
    });
  });

  // Vitest passes no signal; a caller that awaits the setup inside an effect passes its own, so that interrupting it
  // stops the build too.
  return (project: SetupProject, signal?: AbortSignal) => {
    return Effect.runPromiseWith(Context.empty())(handed(project).pipe(provideBuilt(KIT_SERVICES)), {
      signal,
    });
  };
};

declare module 'vitest' {
  /**
   * What the global setup hands the tests.
   */
  export interface ProvidedContext {
    readonly staleBundle: string;
  }
}
