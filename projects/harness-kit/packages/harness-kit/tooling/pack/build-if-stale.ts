import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Layer, Path } from 'effect';
import { Digest } from 'effect/crypto';
import { ChildProcess } from 'effect/process';

import { ensureBuilt } from './ensure-built.ts';
import { PackFailed } from './pack-failures.ts';
import { bundledSources } from './source-hashes.ts';

/**
 * How long the build may take to stop once interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * Runs the package's build (`node tooling/pack/build.ts`, its output written as it comes) and fails unless it exits 0.
 */
const runBuild = Effect.fnUntraced(function* (packageRoot: string) {
  const ended = yield* runProcess(
    ChildProcess.make('node', ['tooling/pack/build.ts'], {
      cwd: packageRoot,
      forceKillAfter: SHUTDOWN_GRACE,
      stderr: 'inherit',
      stdin: 'ignore',
      stdout: 'inherit',
    }),
  ).pipe(
    Effect.mapError((error) => {
      return PackFailed.make({
        message: `the build could not run: ${error.message}`,
      });
    }),
  );

  if (ended.exitCode !== 0) {
    return yield* PackFailed.make({
      message: `the build exited ${ended.exitCode}; its output is above.`,
    });
  }

  return ended;
});

/**
 * The package's `pretest` step: builds the bundle (`npm run build`) when it is missing or built from other sources than
 * the current ones, and does nothing when it is current, so `npm run test` neither fails on a stale `dist/` nor
 * rebuilds a current one (the turbo `test` task builds first, and finds it current).
 */
const buildIfStale = Effect.gen(function* () {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');
  const sources = yield* bundledSources(packageRoot);

  yield* ensureBuilt(packageRoot, sources, runBuild(packageRoot));
});

buildIfStale.pipe(Effect.provide(Layer.merge(NodeServices.layer, Digest.layerWebCrypto)), NodeRuntime.runMain());
