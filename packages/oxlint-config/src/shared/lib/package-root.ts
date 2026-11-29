import { existsSync } from 'node:fs';
import { dirname, join, parse } from 'node:path';

import { Array, type Option } from 'effect';

/**
 * The directories from a file's directory up to the filesystem root, nearest first.
 */
const ancestors = (directory: string): readonly string[] => {
  const parent = dirname(directory);

  if (parent === directory) {
    return [directory];
  }

  return [directory, ...ancestors(parent)];
};

/**
 * The package a file belongs to: its nearest ancestor directory that holds a `package.json`. It is found from the
 * file's own path, never from the working directory, because Oxlint runs from the repository root, a package or an
 * editor, and lints files of several packages in one run.
 */
export const packageRoot = (filename: string): Option.Option<string> => {
  return Array.findFirst(ancestors(parse(filename).dir), (directory) => {
    return existsSync(join(directory, 'package.json'));
  });
};
