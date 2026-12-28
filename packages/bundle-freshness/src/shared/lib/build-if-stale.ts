import { Effect, type Option } from 'effect';

import { bundledSources } from '#src/shared/lib/bundle-hashes.ts';
import { bundleCheck, bundleProblem } from '#src/shared/lib/bundle-problem.ts';
import { ensureBuilt } from '#src/shared/lib/ensure-built.ts';
import { announceRebuild } from '#src/shared/lib/rebuild-notice.ts';
import { type BuildCommand, runBuild } from '#src/shared/lib/run-build.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

/**
 * What a kit's `pretest` step is told: its name, which leads the line it prints, the package's folder, the command that
 * builds it and, optionally, the check of its own on what the build wrote (`bundleProblem`).
 */
interface PretestBuild<Failure = never, Services = never> {
  readonly build: BuildCommand;
  readonly further?: (root: string) => Effect.Effect<Option.Option<string>, Failure, Services>;
  readonly name: string;
  readonly packageRoot: string;
}

/**
 * A kit's `pretest` step: builds the bundle when it is missing or built from other sources than the current ones, and
 * does nothing when it is current, so `npm run test` neither fails on a stale `dist/` nor rebuilds a current one (the
 * turbo `test` task builds first, and finds it current). A rebuild's output is collected, not written, so that it does
 * not bury the test results below it: one line, led by the kit's name and printed before the build starts
 * (`announceRebuild`), says that it builds, before which package's script and what the check found (the first source
 * that differs from what the bundle was built from), and a failure carries the output.
 */
export const buildIfStale = Effect.fn('buildIfStale')(function* <Failure = never, Services = never>(config: BundleConfig, step: PretestBuild<Failure, Services>) {
  const sources = yield* bundledSources(step.packageRoot, config);

  yield* ensureBuilt(step.packageRoot, config, {
    announce: (problem) => {
      return announceRebuild(step.name, problem);
    },
    build: runBuild(step.packageRoot, config, {
      ...step.build,
      output: 'capture',
    }),
    problem: bundleProblem(step.packageRoot, config, bundleCheck(sources, step.further)),
  });
});
