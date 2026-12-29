import { Effect, Function, Option, Path } from 'effect';

import { bundledSources } from '#src/shared/lib/bundle-hashes.ts';
import { bundleCheck, bundleProblem } from '#src/shared/lib/bundle-problem.ts';
import { ensureBuilt } from '#src/shared/lib/ensure-built.ts';
import { announceRebuild } from '#src/shared/lib/rebuild-notice.ts';
import { type BuildCommand, runBuild } from '#src/shared/lib/run-build.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

/**
 * What a Vitest global setup builds with: the command that builds the package and,
 * optionally, the check of the kit's own on what the build wrote (`bundleProblem`).
 */
export interface SetupBuild<Failure = never, Services = never> {
  readonly build: BuildCommand;
  readonly further?: (root: string) => Effect.Effect<Option.Option<string>, Failure, Services>;
}

/**
 * Builds the package at `root` when its bundle is not current (`ensureBuilt`, which does nothing where the config's
 * `noBuildVariable` is true) and tells whether it built, for a Vitest global setup: `npx vp test run <file>` then needs
 * no prior `npm run build`, and a current bundle costs one comparison of hashes. A line led by the package's folder
 * name says before the build that it rebuilds, and why (`announceRebuild`), so the wait does not look like a hang.
 */
export const ensureBundle = Effect.fn('ensureBundle')(function* <Failure = never, Services = never>(root: string, config: BundleConfig, setup: SetupBuild<Failure, Services>) {
  const sources = yield* bundledSources(root, config);
  const path = yield* Path.Path;

  const built = yield* ensureBuilt(root, config, {
    announce: (problem) => {
      return announceRebuild(path.basename(root), problem);
    },
    build: runBuild(root, config, setup.build),
    problem: bundleProblem(root, config, bundleCheck(sources, setup.further)),
  });

  return Option.isSome(built);
});

/**
 * What is wrong with the bundle of the package at `root` and what to do about it (the config's
 * `buildAdvice`), or an empty text when nothing is: what a Vitest global setup hands the
 * tests, so that a run where the build is switched off or failed to leave a current bundle
 * stops on one built from other sources instead of failing like a regression of the code.
 */
export const bundleProblemText = Effect.fn('bundleProblemText')(function* <Failure = never, Services = never>(root: string, config: BundleConfig, further?: (root: string) => Effect.Effect<Option.Option<string>, Failure, Services>) {
  const sources = yield* bundledSources(root, config);

  const problem = yield* bundleProblem(root, config, bundleCheck(sources, further));

  return Option.match(problem, {
    onNone: Function.constant(''),
    onSome: (found) => {
      return `dist is not current, run build: ${found}, ${config.buildAdvice}`;
    },
  });
});
