import { changedSource, hashSources, provideBuilt } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path } from 'effect';
import { Digest } from 'effect/crypto';

/**
 * The hashes of the files of a docs app's source folders as they are at the call, one line each. A folder that is not
 * there has none, and each is named by its own name, so a restored build works in another checkout.
 */
export const siteHashes = Effect.fn('siteHashes')(function* (sources: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const present = yield* Effect.filter(
    sources,
    (source) => {
      return fileSystem.exists(source);
    },
    {
      concurrency: 1,
    },
  );

  const inputs = Array.map(present, (source) => {
    return {
      root: path.dirname(source),
      source: path.basename(source),
    };
  });

  return yield* hashSources(inputs).pipe(provideBuilt(Digest.layerWebCrypto));
});

/**
 * Whether the hashes a build recorded are those of the current sources: the first file that differs, none when they
 * agree.
 */
export const changedSinceBuild = Effect.fn('changedSinceBuild')(function* (recordFile: string, sources: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const recorded = yield* fileSystem.exists(recordFile);

  if (!recorded) {
    return Option.some(recordFile);
  }

  const built = yield* fileSystem.readFileString(recordFile);
  const current = yield* siteHashes(sources);

  return changedSource(built, current);
});

/**
 * Records the hashes of the sources a build read ({@link siteHashes}, read before the build) in the given file.
 */
export const writeSourceHashes = Effect.fn('writeSourceHashes')(function* (recordFile: string, hashes: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.writeFileString(recordFile, hashes);
});
