import { Array, pipe, String } from 'effect';

/**
 * The folders a file lies in, from the repository root (an empty path) down to its own.
 */
export const foldersAbove = (path: string): readonly string[] => {
  const segments = String.split(path, '/');

  return Array.map(segments, (_segment, depth) => {
    return pipe(Array.take(segments, depth), Array.join('/'));
  });
};

/**
 * The repository paths a path in a document may stand for: read from the repository root and from each folder the
 * document lies in, down to its own.
 */
export const pathsFromAbove = (from: string, path: string): readonly string[] => {
  return Array.map(foldersAbove(from), (folder) => {
    if (String.isEmpty(folder)) {
      return path;
    }

    return `${folder}/${path}`;
  });
};
