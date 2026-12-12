import { changedSource, hashSources, provideBuilt } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path } from 'effect';
import { Digest } from 'effect/crypto';

/**
 * Records the docs app's existing folders under their own names so a restored build works in another checkout.
 */
const siteHashes = Effect.fn('siteHashes')(function* (sources: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const present = yield* Effect.filter(sources, (source) => {
    return fileSystem.exists(source);
  });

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
 * Records the hashes of the sources a build reads in the given file.
 */
export const writeSourceHashes = Effect.fn('writeSourceHashes')(function* (recordFile: string, sources: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* siteHashes(sources);

  yield* fileSystem.writeFileString(recordFile, text);
});
