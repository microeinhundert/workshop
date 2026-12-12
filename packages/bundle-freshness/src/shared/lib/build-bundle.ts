import { Effect, Path } from 'effect';

import { underBuildLock } from '#src/shared/lib/build-lock.ts';
import { buildInStaging } from '#src/shared/lib/staged-build.ts';
import { writeSourceHashes } from '#src/shared/lib/write-source-hashes.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';

/**
 * The kit's build (`npm run build`, as its `tooling/pack/build.ts` runs it): `vp pack` and the hashes of the bundled
 * sources, written into a folder of their own beside `dist/` (`buildInStaging`), which replaces `dist/` only once both
 * have passed and the build still holds the lock, so a run that reads `dist/` meets the previous build whole. It runs
 * under the build lock (`underBuildLock`) unless `ensureBuilt` started it and holds the lock itself, so that no two
 * builds write `dist/` at once, whether `npm run test` or a person started them. `pack` is the bundling step (`pack` of
 * `pack.ts`, which runs `vp pack`, unless a test stands in for it).
 */
export const buildBundle = Effect.fn('buildBundle')(function* <Failure, Services>(packageRoot: string, config: BundleConfig, pack: (packageRoot: string, folder: string) => Effect.Effect<unknown, Failure, Services>) {
  const path = yield* Path.Path;

  yield* underBuildLock(
    packageRoot,
    buildInStaging(path.join(packageRoot, 'dist'), (staging) => {
      return Effect.gen(function* () {
        yield* pack(packageRoot, staging);
        yield* writeSourceHashes(packageRoot, staging, config);
      });
    }),
  );
});
