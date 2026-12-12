import { NodeRuntime } from '@effect/platform-node';
import { underBuildLock } from '@microeinhundert/bundle-freshness/shared/lib/build-lock.ts';
import { pack } from '@microeinhundert/bundle-freshness/shared/lib/pack.ts';
import { writeSourceHashes } from '@microeinhundert/bundle-freshness/shared/lib/write-source-hashes.ts';
import { withBuildFailureReport } from '@microeinhundert/bundle-freshness/shared/model/pack-failures.ts';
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
 * The package's build (`npm run build`): `vp pack`, then the compile hints, the hashes of the bundled sources, the
 * reference and the list of the files it wrote (`dist/files.txt`, which tells a `dist/` holding another build's files,
 * left by a turbo cache restore, from this build's), all written into a folder of its own beside `dist/`
 * (`dist.next-<unique>/`), which replaces `dist/` only once every step has passed (`buildKitInStaging`), so the hooks
 * and the docs keep the previous build while this one runs. It runs under the build lock (`dist.lock`) unless
 * `ensureKitBuilt` started it, which holds the lock itself and whose record the build takes over (`underBuildLock`), so
 * that no two builds swap `dist/` at once.
 */
const build = Effect.gen(function* () {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');

  yield* underBuildLock(
    packageRoot,
    buildKitInStaging(path.join(packageRoot, 'dist'), (staging) => {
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
