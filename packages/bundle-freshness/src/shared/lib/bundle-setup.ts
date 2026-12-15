import { Effect, Function, Option } from 'effect';

import { bundleCheck, bundleProblem } from '#src/shared/lib/bundle-problem.ts';
import { ensureBuilt } from '#src/shared/lib/ensure-built.ts';
import { type BuildCommand, runBuild } from '#src/shared/lib/run-build.ts';
import { bundledSources } from '#src/shared/lib/source-hashes.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

/**
 * What a Vitest global setup builds with: the command that builds the package and, optionally, the check of the kit's
 * own on what the build wrote (`bundleProblem`).
 */
export interface SetupBuild<Failure = never, Services = never> {
  readonly build: BuildCommand;
  readonly further?: ((root: string) => Effect.Effect<Option.Option<string>, Failure, Services>);
}

/**
 * Builds the package at `root` when its bundle is not current (`ensureBuilt`, which does nothing where the config's
 * `noBuildVariable` is true) and tells whether it built, for a Vitest global setup: `npx vp test run <file>` then needs
 * no prior `npm run build`, and a current bundle costs one comparison of hashes.
 */
export const ensureBundle = Effect.fn('ensureBundle')(function* <Failure = never, Services = never>(root: string, config: BundleConfig, setup: SetupBuild<Failure, Services>) {
  const sources = yield* bundledSources(root, config);

  const built = yield* ensureBuilt(root, config, {
    build: runBuild(root, config, setup.build),
    problem: bundleProblem(root, config, bundleCheck(sources, setup.further)),
  });

  return Option.isSome(built);
});

/**
 * What is wrong with the bundle of the package at `root`, or an empty text when nothing is: what a Vitest global setup
 * hands the tests, so that a run where the build is switched off or failed to leave a current bundle stops on one
 * built from other sources instead of failing like a regression of the code.
 */
export const bundleProblemText = Effect.fn('bundleProblemText')(function* <Failure = never, Services = never>(root: string, config: BundleConfig, further?: (root: string) => Effect.Effect<Option.Option<string>, Failure, Services>) {
  const sources = yield* bundledSources(root, config);

  const problem = yield* bundleProblem(root, config, bundleCheck(sources, further));

  return Option.getOrElse(problem, Function.constant(''));
});
