import { Array, Effect, FileSystem } from 'effect';

import { releaseNamed } from '#src/app/vite/covered-release.ts';
import { textFiles } from '#src/shared/api/text-files.ts';
import type { CoveredRelease } from '#src/shared/model/covered-release.ts';
import { pinnedInstalls } from '#src/shared/model/install-commands.ts';

/**
 * What a stamp is asked: the package, and the files and folders whose install commands name it.
 */
interface StampRequest {
  readonly name: string;
  readonly paths: readonly string[];
}

/**
 * Writes the release into one file where an install command of it
 * names another version or none; gives whether it changed the file.
 */
const stampFile = Effect.fn('stampFile')(function* (file: string, release: CoveredRelease) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);
  const stamped = pinnedInstalls(text, release);

  if (stamped === text) {
    return false;
  }

  yield* fileSystem.writeFileString(file, stamped);

  return true;
});

/**
 * Makes every install command of the named package, in the text files the given paths name, name the version the
 * package's manifest has in the repository at `root`. Gives the release and the files it changed. A release runs it
 * once its manifest has the new version, so the docs it ships install what they describe.
 */
export const stampVersion = Effect.fn('stampVersion')(function* (root: string, { name, paths }: StampRequest) {
  const release = yield* releaseNamed(root, name);

  const files = yield* Effect.forEach(paths, textFiles, {
    concurrency: 1,
  });

  const changed = yield* Effect.filter(
    Array.flatten(files),
    (file) => {
      return stampFile(file, release);
    },
    {
      concurrency: 1,
    },
  );

  return {
    changed,
    release,
  };
});
