import { existsSync, readdirSync } from 'node:fs';
import { basename, join, sep } from 'node:path';

import { Array, pipe, String } from 'effect';

/**
 * The folders of a package whose modules a test can mirror.
 */
const MIRRORED_FOLDERS: readonly string[] = ['scripts', 'src', 'tooling'];

/**
 * A source module a test file is named after, and the path the test belongs at for it.
 */
export interface MirroredTest {
  readonly module: string;
  readonly test: string;
}

/**
 * The paths, relative to the package, of the modules named `name.ts` in the folders a test mirrors.
 */
const modulesNamed = (root: string, name: string): readonly string[] => {
  return Array.flatMap(MIRRORED_FOLDERS, (folder) => {
    if (!existsSync(join(root, folder))) {
      return [];
    }

    const paths = readdirSync(join(root, folder), {
      encoding: 'utf8',
      recursive: true,
    });

    return Array.flatMap(paths, (path) => {
      if (basename(path) !== `${name}.ts`) {
        return [];
      }

      return [pipe(join(folder, path), String.split(sep), Array.join('/'))];
    });
  });
};

/**
 * The modules a test file is named after that exist elsewhere in the package, each with the path the test belongs at: the
 * test's own file name, in the folder that mirrors the module (`src/shared/lib/format.ts` is tested in `tests/shared/lib/`,
 * `tooling/lint/plugin.ts` in `tests/tooling/lint/`).
 */
export const mirroredTests = (root: string, relativePath: string): readonly MirroredTest[] => {
  const testName = basename(relativePath);
  const moduleName = pipe(testName, String.split('.'), Array.headNonEmpty);

  return Array.map(modulesNamed(root, moduleName), (modulePath) => {
    const folder = pipe(modulePath, String.replace(/^src\//u, ''), String.split('/'), Array.dropRight(1), Array.join('/'));

    return {
      module: modulePath,
      test: Array.join(Array.filter(['tests', folder, testName], String.isNonEmpty), '/'),
    };
  });
};
