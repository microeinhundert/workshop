import { Array, Effect, FileSystem, Option, Path, pipe, Record, String, Tuple } from 'effect';
import { Url } from 'effect/http';

import { helpersOf } from './effect-signatures.ts';
import type { ModuleFile, Resolve } from './effect-source-scope.ts';

/**
 * Where the sources of the installed Effect are.
 */
const sourceRoot = Effect.gen(function* () {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve('effect/package.json')));
  const manifest = yield* path.fromFileUrl(url);

  return path.join(path.dirname(manifest), 'src');
});

/**
 * Whether a source file of the installed Effect is a module that holds helpers: not the index of a folder, an internal
 * module or a declaration file.
 */
const isModule = (file: string): boolean => {
  return pipe(file, String.endsWith('.ts')) && !pipe(file, String.endsWith('.d.ts')) && !pipe(file, String.endsWith('index.ts')) && !pipe(file, String.includes('internal/'));
};

/**
 * The source files of the installed Effect below a folder, with their path below it.
 */
const readSources = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(root, {
    recursive: true,
  });

  return yield* Effect.forEach(
    Array.filter(entries, String.endsWith('.ts')),
    (entry) => {
      return Effect.map(fileSystem.readFileString(path.join(root, entry)), (text): readonly [string, ModuleFile] => {
        return Tuple.make(entry, {
          path: path.join(root, entry),
          text,
        });
      });
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * The helpers of every module of the installed Effect sources, by `Module.helper`, read from the syntax tree of each
 * module: `dual` helpers with the arguments that make a call data-first, and unary helpers.
 */
export const installedHelpers = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* sourceRoot;
  const files = yield* readSources(root);

  const byPath = Record.fromEntries(
    Array.map(files, ([, file]) => {
      return Tuple.make(file.path, file);
    }),
  );

  /**
   * The source file a relative specifier names, from the file that imports it.
   */
  const resolve: Resolve = (specifier, from) => {
    return Record.get(byPath, path.resolve(path.dirname(from), specifier));
  };

  return pipe(
    files,
    Array.filter(([entry]) => {
      return isModule(entry);
    }),
    Array.flatMap(([entry, file]) => {
      const module = pipe(entry, String.slice(0, -3), String.replaceAll('/', '.'));

      return pipe(
        helpersOf(module, file, resolve),
        Record.toEntries,
        Array.map(([name, classification]) => {
          return Tuple.make(`${module}.${name}`, classification);
        }),
      );
    }),
    Record.fromEntries,
  );
});

/**
 * The module a `Module.helper` name belongs to, and the helper.
 */
export const splitName = (name: string): readonly [string, string] => {
  const dot = pipe(
    name,
    String.lastIndexOf('.'),
    Option.getOrElse(() => {
      return name.length;
    }),
  );

  return Tuple.make(pipe(name, String.slice(0, dot)), pipe(name, String.slice(dot + 1)));
};
