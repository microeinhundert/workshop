import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Console, Effect, Layer, Option, Path, String } from 'effect';
import { Digest } from 'effect/crypto';
import { ChildProcess } from 'effect/process';

import { bundleProblem } from '#tests/helpers/bundle-freshness.ts';

import { PackFailed, withBuildFailureReport } from './pack-failures.ts';
import { bundledSources } from './source-hashes.ts';

/**
 * Runs `npm run build` in the package with its output collected, and fails with what it wrote (standard error, or
 * standard output where standard error is empty, as `vp pack` reports there) unless it exits 0.
 */
const runBuild = Effect.fnUntraced(function* (packageRoot: string) {
  const ended = yield* runProcess(
    ChildProcess.make('npm', ['run', '-s', 'build'], {
      cwd: packageRoot,
      extendEnv: true,
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.mapError((error) => {
      return PackFailed.make({
        message: `The build could not run: ${error.message}`,
      });
    }),
  );

  if (ended.exitCode !== 0) {
    const written = String.trim(String.isNonEmpty(String.trim(ended.stderr)) ? ended.stderr : ended.stdout);

    return yield* PackFailed.make({
      message: `The bundle was stale and its build exited ${ended.exitCode}: ${written}`,
    });
  }
});

/**
 * The package's `pretest` step: builds the bundle (`npm run build`) when it is missing or built from other sources than
 * the current ones, and does nothing when it is current, so `npm run test` neither runs the bundled-bin tests against
 * an old `dist/` nor rebuilds a current one (the turbo `test` task builds first, and finds it current). A rebuild's
 * output is collected, not written, so that it does not bury the test results below it: one line says it ran, and a
 * failure carries the output.
 */
const buildIfStale = Effect.gen(function* () {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');
  const sources = yield* bundledSources(packageRoot);
  const problem = yield* bundleProblem(packageRoot, sources);

  if (Option.isNone(problem)) {
    return;
  }

  yield* runBuild(packageRoot);
  yield* Console.log('workspace-checks: the bundle was stale and is rebuilt (`npm run build` shows the build output)');
});

buildIfStale.pipe(
  withBuildFailureReport,
  Effect.provide(withLayerFailureReport(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
  }),
);
