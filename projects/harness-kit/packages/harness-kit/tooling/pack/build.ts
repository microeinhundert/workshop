import { NodeRuntime } from '@effect/platform-node';
import { underBuildLock } from '@microeinhundert/bundle-freshness/shared/lib/build-lock.ts';
import { writeSourceHashes } from '@microeinhundert/bundle-freshness/shared/lib/write-source-hashes.ts';
import { PackFailed, withBuildFailureReport } from '@microeinhundert/bundle-freshness/shared/model/pack-failures.ts';
import { runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { applyCompileHints } from '../compile-hints/apply-compile-hints.ts';
import { REFERENCE_LAYER } from '../reference/reference-layer.ts';
import { writeReference } from '../reference/write-reference.ts';
import { withBuildDebug } from './build-debug.ts';
import { writeBuildFiles } from './build-files.ts';
import { BUNDLE } from './bundle-config.ts';
import { packEnvironment } from './pack-environment.ts';
import { buildInStaging } from './staged-build.ts';

/**
 * Bundles the entries into the given folder with `vp pack`, its output written to the build's own, as it comes, and
 * fails unless it exits 0.
 */
const pack = Effect.fn('pack')(function* (packageRoot: string, folder: string) {
  const environment = yield* packEnvironment(packageRoot);

  const ended = yield* runProcess(
    ChildProcess.make('vp', ['pack', '--out-dir', folder], {
      cwd: packageRoot,
      env: environment,
      extendEnv: true,
      forceKillAfter: WRITE_GRACE,
      stderr: 'inherit',
      stdin: 'ignore',
      stdout: 'inherit',
    }),
  ).pipe(
    Effect.mapError((error) => {
      return PackFailed.make({
        message: `vp pack could not run: ${error.message}`,
      });
    }),
  );

  if (ended.exitCode !== 0) {
    return yield* PackFailed.make({
      message: `vp pack exited ${ended.exitCode}; its output is above.`,
    });
  }

  return ended;
});

/**
 * The package's build (`npm run build`): `vp pack`, then the compile hints, the hashes of the bundled sources, the
 * reference and the list of the files it wrote (`dist/files.txt`, which tells a `dist/` holding another build's files,
 * left by a turbo cache restore, from this build's), all written into a folder of its own beside `dist/`
 * (`dist.next-<unique>/`), which replaces `dist/` only once every step has passed (`buildInStaging`), so the hooks and
 * the docs keep the previous build while this one runs. It runs under the build lock (`dist.lock`) unless `ensureBuilt`
 * started it, which holds the lock itself and whose record the build takes over (`underBuildLock`), so that no two
 * builds swap `dist/` at once.
 */
const build = Effect.gen(function* () {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');

  yield* underBuildLock(
    packageRoot,
    buildInStaging(path.join(packageRoot, 'dist'), (staging) => {
      return Effect.gen(function* () {
        yield* pack(packageRoot, staging);
        yield* applyCompileHints(packageRoot, staging);
        yield* writeSourceHashes(packageRoot, staging, BUNDLE);
        yield* writeReference(staging);
        yield* writeBuildFiles(staging);
      });
    }),
  );
});

build.pipe(
  withBuildDebug,
  withBuildFailureReport,
  Effect.provide(withLayerFailureReport(REFERENCE_LAYER)),
  NodeRuntime.runMain({
    disableErrorReporting: true,
  }),
);
