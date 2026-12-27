import { Array, Result } from 'effect';

import type { ObservedFile } from '#src/features/observe/model/observed-state.ts';

/**
 * The names of the files a release lacks, in the order of the configuration.
 */
export const lackedFiles = (files: readonly ObservedFile[]) => {
  return Array.filterMap(files, ({ name, whole }) => {
    if (whole) {
      return Result.failVoid;
    }

    return Result.succeed(name);
  });
};

/**
 * The names of the files a release lacks of those one builder builds: the workflow, whose run attaches them, or a
 * person, who attaches them from their machine.
 */
export const lackedFrom = (builder: ObservedFile['builder'], files: readonly ObservedFile[]) => {
  return lackedFiles(
    Array.filter(files, (file) => {
      return file.builder === builder;
    }),
  );
};
