import { changedSource, filesBelow, type HashSource, hashSources, provideBuilt } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path, pipe } from 'effect';
import { Digest } from 'effect/crypto';

import { SHELL_SOURCES, SITE_SOURCES, TYPINGS_FOLDER } from '#src/shared/model/site-sources.ts';

/**
 * The folders the site of the docs app at the given folder is built from, each by its path from the root a record names
 * its files from, so a restored build works in another checkout: the app for its own folders, and the repository, four
 * folders above the app (`projects/<project>/apps/docs`), for the shell's. A folder that is not there is left out.
 */
const siteSources = Effect.fnUntraced(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const own = Array.map(SITE_SOURCES, (source) => {
    return {
      root: directory,
      source,
    };
  });

  const shell = {
    root: path.resolve(directory, '..', '..', '..', '..'),
    source: SHELL_SOURCES,
  };

  return yield* Effect.filter(
    [...own, shell],
    ({ root, source }) => {
      return fileSystem.exists(path.join(root, source));
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Whether the files of a folder of this name can be sources: not React Router's route typings, which a dev server
 * writes into the app's own source and the end of a build removes, nor installed packages.
 */
const holdsSources = (name: string) => {
  return name !== TYPINGS_FOLDER && name !== 'node_modules';
};

/**
 * The files of a source folder, each from the same root as the folder.
 */
const filesOf = Effect.fnUntraced(function* ({ root, source }: HashSource) {
  const path = yield* Path.Path;
  const files = yield* filesBelow(path.join(root, source), holdsSources);

  return Array.map(files, (file) => {
    return {
      root,
      source: path.join(source, file),
    };
  });
});

/**
 * The hashes of the files the site of the docs app at the given folder is built from, as they are at the call, one line
 * each.
 */
export const siteHashes = Effect.fn('siteHashes')(function* (directory: string) {
  const sources = yield* siteSources(directory);

  const files = yield* Effect.forEach(sources, filesOf, {
    concurrency: 1,
  });

  return yield* pipe(files, Array.flatten, hashSources, provideBuilt(Digest.layerWebCrypto));
});

/**
 * Whether the hashes a build of the docs app at the given folder recorded are those of its current sources: the first
 * file that differs, none when they agree.
 */
export const changedSinceBuild = Effect.fn('changedSinceBuild')(function* (recordFile: string, directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const recorded = yield* fileSystem.exists(recordFile);

  if (!recorded) {
    return Option.some(recordFile);
  }

  const built = yield* fileSystem.readFileString(recordFile);
  const current = yield* siteHashes(directory);

  return changedSource(built, current);
});

/**
 * Records the hashes of the sources a build read ({@link siteHashes}, read before the build) in the given file.
 */
export const writeSourceHashes = Effect.fn('writeSourceHashes')(function* (recordFile: string, hashes: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.writeFileString(recordFile, hashes);
});
