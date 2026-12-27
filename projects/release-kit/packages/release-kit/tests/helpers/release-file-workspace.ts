import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import type { ReleaseFile } from '#src/features/config/model/release-files.ts';
import { readyReleaseFile } from '#src/features/kinds/lib/release-file.ts';
import { Archiver } from '#src/shared/api/archiver.ts';

/**
 * An archive of the given paths.
 */
export const archiveOf = (...pack: readonly string[]): ReleaseFile => {
  return {
    name: 'widgets-{version}.tar.gz',
    pack,
  };
};

/**
 * Readies a release file of the workspace in a folder at version 1.2.0 with the system's own `tar`.
 */
export const ready = (folder: string, file: ReleaseFile) => {
  return readyReleaseFile(folder, file, '1.2.0').pipe(Effect.provideServiceEffect(Archiver, Archiver.make));
};

/**
 * A workspace of the given files and symbolic links (the link's path and where it leads).
 */
export const workspaceOf = Effect.fnUntraced(function* (files: FileTree, links: readonly (readonly [string, string])[] = []) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* temporaryDirectory(files);

  yield* Effect.forEach(
    links,
    ([link, target]) => {
      return fileSystem.symlink(target, path.join(root, link));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return root;
});
