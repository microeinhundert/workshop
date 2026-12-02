import { Array, Filter, pipe, Result } from 'effect';

import type { BundleFile } from '#src/app/vite/browser-bundle.ts';

/**
 * A chunk of a browser build: an entry or a shared chunk.
 */
type Chunk = Extract<
  BundleFile,
  {
    readonly type: 'chunk';
  }
>;

/**
 * An asset of a browser build: the stylesheet.
 */
type Asset = Extract<
  BundleFile,
  {
    readonly type: 'asset';
  }
>;

/**
 * The chunks among a build's files.
 */
export const chunksOf = (files: readonly BundleFile[]): readonly Chunk[] => {
  return Array.filter(files, (file): file is Chunk => {
    return file.type === 'chunk';
  });
};

/**
 * The assets among a build's files.
 */
export const assetsOf = (files: readonly BundleFile[]): readonly Asset[] => {
  return Array.filter(files, (file): file is Asset => {
    return file.type === 'asset';
  });
};

/**
 * The file names of the entry chunks.
 */
export const entryNames = (files: readonly BundleFile[]) => {
  return Array.filterMap(chunksOf(files), (chunk) => {
    return pipe(
      chunk,
      Filter.fromPredicate((candidate) => {
        return candidate.isEntry;
      }),
      Result.map(({ fileName }) => {
        return fileName;
      }),
    );
  });
};

/**
 * The file names of the chunks that are no entry.
 */
export const sharedNames = (files: readonly BundleFile[]) => {
  return Array.filterMap(chunksOf(files), (chunk) => {
    return pipe(
      chunk,
      Filter.fromPredicate((candidate) => {
        return !candidate.isEntry;
      }),
      Result.map(({ fileName }) => {
        return fileName;
      }),
    );
  });
};

/**
 * The code of the chunk with the file name.
 */
export const codeOf = (files: readonly BundleFile[], fileName: string) => {
  return Array.filterMap(chunksOf(files), (chunk) => {
    return pipe(
      chunk,
      Filter.fromPredicate((candidate) => {
        return candidate.fileName === fileName;
      }),
      Result.map(({ code }) => {
        return code;
      }),
    );
  });
};
