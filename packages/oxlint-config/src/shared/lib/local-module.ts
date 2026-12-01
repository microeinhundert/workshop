import { dirname, join } from 'node:path';

import { Array, Option, pipe, Record, String } from 'effect';

import type { ModuleFile } from './effect-source-scope.ts';
import { packageManifest, readText } from './package-manifest.ts';
import { packageRoot } from './package-root.ts';

/**
 * The path a subpath import pattern of a `package.json` maps a specifier to, relative to the package root: `#src/*`
 * maps `#src/lib/x.ts` to `./src/lib/x.ts` when its target is `./src/*`; a pattern without `*` maps only itself.
 */
const subpathTarget = (specifier: string, pattern: string, target: string): Option.Option<string> => {
  if (!pipe(pattern, String.endsWith('*'))) {
    return Option.liftPredicate(target, () => {
      return pattern === specifier;
    });
  }

  const prefix = pipe(pattern, String.slice(0, -1));

  return Option.map(Option.liftPredicate(specifier, String.startsWith(prefix)), (matched) => {
    return pipe(target, String.replace('*', pipe(matched, String.slice(prefix.length))));
  });
};

/**
 * The path of the module a subpath import (`#src/lib/x.ts`) of a file's package names, through the `imports` of the
 * package's `package.json`.
 */
const subpathModulePath = (filename: string, specifier: string): Option.Option<string> => {
  return Option.flatMap(packageRoot(filename), (root) => {
    return Option.flatMap(packageManifest(root), (manifest) => {
      return pipe(
        Record.toEntries(manifest.imports),
        Array.findFirst(([pattern, target]) => {
          return subpathTarget(specifier, pattern, target);
        }),
        Option.map((target) => {
          return join(root, target);
        }),
      );
    });
  });
};

/**
 * The path of the module of its own package that a file imports: a relative specifier from the file's folder, a
 * subpath import (`#src/…`) through the package's `package.json`; none for a package specifier.
 */
const localModulePath = (filename: string, specifier: string): Option.Option<string> => {
  if (pipe(specifier, String.startsWith('#'))) {
    return subpathModulePath(filename, specifier);
  }

  return Option.liftPredicate(join(dirname(filename), specifier), () => {
    return pipe(specifier, String.startsWith('.'));
  });
};

/**
 * The module of its own package that a file imports, with its text; none when the specifier names another package or
 * the module cannot be read. A rule reads it synchronously, as `package-manifest.ts` reads a `package.json`.
 */
export const localModule = (filename: string, specifier: string): Option.Option<ModuleFile> => {
  return Option.flatMap(localModulePath(filename, specifier), (path) => {
    return Option.map(readText(path), (text) => {
      return {
        path,
        text,
      };
    });
  });
};
