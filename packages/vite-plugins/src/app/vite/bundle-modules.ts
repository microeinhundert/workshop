import { Array, Effect, Function, Match, Number, Path, pipe, Record, Schema, String, Tuple } from 'effect';

import type { BundleFile } from '#src/app/vite/browser-bundle.ts';

/**
 * Where the dev server serves the size of every module of the last browser bundle, as JSON by module name (see
 * {@link moduleSizes}), for the browser tests, which report the modules that grew. Vite keeps paths that start with
 * `/@` to itself, so no route of the Site's matches it.
 */
export const BUNDLE_MODULES_PATH = '/@studio-assets/bundle-modules.json';

/**
 * The size of every module of a browser bundle, by {@link moduleName}: a count of bytes, never negative. The one wire
 * format of {@link BUNDLE_MODULES_PATH}, which the dev server encodes and the browser tests decode.
 */
export const ModuleSizesSchema = Schema.Record(Schema.String, Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)));

/**
 * The size of every module of a browser bundle, by its name.
 */
export type ModuleSizes = typeof ModuleSizesSchema.Type;

/**
 * The folder whose modules are a dependency's, named by their path below it.
 */
const NODE_MODULES = '/node_modules/';

/**
 * The name a module of the bundle goes by, the same on every machine and in every build: a dependency's by its path
 * below the last `node_modules/` (`effect/dist/ByteSize.js`), one of the project or a workspace package by its path
 * relative to the project root (`src/app/ui/hydrate-entry.ts`, `../../packages/ui/src/…`), and a virtual module by its
 * id without the `\0` that marks it (`vite/preload-helper.js`); a query is left out.
 */
export const moduleName = Effect.fnUntraced(function* (root: string, source: string) {
  const path = yield* Path.Path;
  const file = pipe(String.split(source, '?'), Array.headNonEmpty, String.replace(/^\0/u, ''));

  if (pipe(file, String.includes(NODE_MODULES))) {
    return Array.lastNonEmpty(String.split(file, NODE_MODULES));
  }

  if (!path.isAbsolute(file)) {
    return file;
  }

  return path.relative(root, file);
});

/**
 * The modules of every chunk of a bundle, each with the length of its rendered code, by its id.
 */
const renderedModules = (files: readonly BundleFile[]) => {
  return Array.flatMap(files, (file) => {
    return Match.value(file).pipe(
      Match.discriminatorsExhaustive('type')({
        asset: Function.constant([]),
        chunk: ({ modules }) => {
          return Array.map(Record.toEntries(modules), ([moduleId, { renderedLength }]) => {
            return Tuple.make(moduleId, renderedLength);
          });
        },
      }),
    );
  });
};

/**
 * The code the bundle holds of each of its modules, by {@link moduleName}: the length of its rendered code, before
 * minifying, summed over the chunks it is in. A module the bundle tree-shook to nothing is left out.
 */
export const moduleSizes = Effect.fn('moduleSizes')(function* (files: readonly BundleFile[], root: string) {
  const named = yield* Effect.forEach(
    renderedModules(files),
    ([moduleId, length]) => {
      return Effect.map(moduleName(root, moduleId), (name) => {
        return Tuple.make(name, length);
      });
    },
    {
      concurrency: 1,
    },
  );

  return pipe(
    Array.filter(named, ([, length]) => {
      return length > 0;
    }),
    Array.groupBy(([name]) => {
      return name;
    }),
    Record.map((entries) => {
      return Number.sumAll(
        Array.map(entries, ([, length]) => {
          return length;
        }),
      );
    }),
  );
});
