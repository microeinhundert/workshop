import { NodeRuntime } from '@effect/platform-node';
import { pack, underBuildLock, withBuildFailureReport, withRecordedSources } from '@microeinhundert/bundle-freshness';
import { withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Path } from 'effect';

import { applyCompileHints } from '../compile-hints/apply-compile-hints.ts';
import { REFERENCE_LAYER } from '../reference/reference-layer.ts';
import { writeReference } from '../reference/write-reference.ts';
import { withBuildDebug } from './build-debug.ts';
import { writeBuildFiles } from './build-files.ts';
import { BUNDLE } from './bundle-config.ts';
import { buildKitInStaging } from './staged-build.ts';

/**
 * What the record of the bundled sources covers: `vp pack`, the
 * compile hints and the reference, written into the staging folder.
 */
const bundleSteps = Effect.fnUntraced(function* (packageRoot: string, staging: string) {
  yield* pack(packageRoot, staging);
  yield* applyCompileHints(packageRoot, staging);
  yield* writeReference(staging);
});

/**
 * The package's build (`npm run build`): `vp pack`, then the compile hints, the reference and the list of the files it
 * wrote (`dist/files.txt`, which tells a `dist/` holding another build's files, left by a task cache's restore, from
 * this build's), all written into a folder of its own beside `dist/` (`dist.next-<unique>/`), which replaces `dist/`
 * only once every step has passed (`buildKitInStaging`), so the hooks and the docs keep the previous build while this
 * one runs. It runs under the build lock (`dist.lock`) unless `ensureKitBuilt` started it, which holds the lock itself
 * and whose record the build takes over (`underBuildLock`), so that no two builds swap `dist/` at once.
 */
const build = Effect.gen(function* () {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');

  yield* underBuildLock(
    packageRoot,
    buildKitInStaging(path.join(packageRoot, 'dist'), (staging) => {
      return Effect.gen(function* () {
        yield* withRecordedSources(
          {
            config: BUNDLE,
            folder: staging,
            packageRoot,
          },
          bundleSteps(packageRoot, staging),
        );

        // The list comes last, after the hashes are written, so that it names them too.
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
