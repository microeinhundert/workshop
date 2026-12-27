import { provideBuilt } from '@microeinhundert/effect-kit';
import { Context, Effect, Option, Predicate } from 'effect';
import type { TestProject } from 'vite-plus/test/node';

import { bundleProblemText, ensureBundle } from '#src/shared/lib/bundle-setup.ts';
import { type FurtherCheck, KIT_SERVICES } from '#src/shared/lib/kit-programs.ts';
import type { BuildCommand } from '#src/shared/lib/run-build.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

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
