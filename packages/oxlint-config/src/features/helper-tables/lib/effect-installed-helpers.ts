import { Array, Effect, FileSystem, Option, Path, pipe, Predicate, Record, String, Tuple } from 'effect';
import { Url } from 'effect/http';

import { ALIAS_PACKAGES, HELPER_PACKAGES, type HelperPackage } from '../../../shared/lib/effect/effect-packages.ts';
import type { ModuleFile, Resolve } from '../../../shared/lib/parsed-module.ts';
import { type Classification, helpersOf } from './effect-signatures.ts';
import { PackageUnresolved } from './package-resolution-failures.ts';

/**
 * Where the sources of an installed package are.
 */
const sourceRoot = Effect.fnUntraced(function* (packageName: string) {
  const path = yield* Path.Path;

  const specifier = yield* Effect.try({
    catch: (cause) => {
      return PackageUnresolved.make({
        cause,
        message: `${packageName}/package.json cannot be resolved; install the workspace's dependencies`,
        packageName,
      });
    },
    try: () => {
      return import.meta.resolve(`${packageName}/package.json`);
    },
  });

  const url = yield* Effect.fromResult(Url.fromString(specifier));
  const manifest = yield* path.fromFileUrl(url);

  return path.join(path.dirname(manifest), 'src');
});

/**
 * Whether a source file of the installed Effect is a module that holds helpers:
 * not the index of a folder, an internal module or a declaration file.
 */
const isModule: Predicate.Predicate<string> = pipe(String.endsWith('.ts'), Predicate.and(Predicate.not(String.endsWith('.d.ts'))), Predicate.and(Predicate.not(String.endsWith('index.ts'))), Predicate.and(Predicate.not(String.includes('internal/'))));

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
 * The classification of a helper as the tables list it. The helpers of a package other than `effect` are never unary
 * steps: a bare unary helper of another package is as often a constructor (`Router.make(config)`) as a step, and
 * `NodeRuntime.runMain` is no step at all, since a bare `runMain` in a `pipe` is rejected by `strict-void-return` and
 * the step is `runMain()`. A call of `runMain` with a `pipe` is told by `FIRST_ARGUMENTS` instead.
 */
const withoutUnarySteps = (prefix: string, classification: Classification): Classification => {
  return {
    ...classification,
    unary: classification.unary && String.isEmpty(prefix),
  };
};

/**
 * An installed package: its name, where its sources are and the source files in them.
 */
interface InstalledPackage {
  readonly files: readonly (readonly [string, ModuleFile])[];
  readonly name: string;
  readonly root: string;
}

/**
 * The installed package of a name: where its sources are and the source files in them.
 */
const readPackage = Effect.fnUntraced(function* (name: string) {
  const root = yield* sourceRoot(name);

  return {
    files: yield* readSources(root),
    name,
    root,
  };
});

/**
 * Every package the tables list, each with the installed package it is, and the packages an alias leads into.
 */
const readPackages = Effect.gen(function* () {
  const listed = yield* Effect.forEach(
    HELPER_PACKAGES,
    Effect.fnUntraced(function* (helperPackage) {
      const installed = yield* readPackage(helperPackage.name);

      return Tuple.make(helperPackage, installed);
    }),
    {
      concurrency: 'unbounded',
    },
  );

  const aliased = yield* Effect.forEach(ALIAS_PACKAGES, readPackage, {
    concurrency: 'unbounded',
  });

  return {
    aliased,
    listed,
  };
});

/**
 * How the sources read one another: a relative specifier names a file next to the importing one, and a specifier of an
 * installed package (`effect/Runtime`) a file of its sources.
 */
const resolverOf = (packages: readonly InstalledPackage[], path: Path.Path): Resolve => {
  const byPath = Record.fromEntries(
    Array.flatMap(packages, ({ files }) => {
      return Array.map(files, ([, file]) => {
        return Tuple.make(file.path, file);
      });
    }),
  );

  return (specifier, from) => {
    if (pipe(specifier, String.startsWith('.'))) {
      return Record.get(byPath, path.resolve(path.dirname(from), specifier));
    }

    return pipe(
      packages,
      Array.findFirst(({ name }) => {
        return specifier === name || pipe(specifier, String.startsWith(`${name}/`));
      }),
      Option.flatMap(({ name, root }) => {
        return Record.get(byPath, path.join(root, `${pipe(specifier, String.slice(name.length + 1))}.ts`));
      }),
    );
  };
};

/**
 * The helpers of the modules of one package, by `Module.helper`, with the prefix of the package in front of the module.
 */
const helpersOfPackage = ({ prefix }: HelperPackage, { files }: InstalledPackage, resolve: Resolve): readonly (readonly [string, Classification])[] => {
  return pipe(
    files,
    Array.filter(([entry]) => {
      return isModule(entry);
    }),
    Array.flatMap(([entry, file]) => {
      const module = pipe(prefix, String.concat(pipe(entry, String.slice(0, -3), String.replaceAll('/', '.'))));

      return pipe(
        helpersOf(module, file, resolve),
        Record.toEntries,
        Array.map(([helper, classification]) => {
          return Tuple.make(`${module}.${helper}`, withoutUnarySteps(prefix, classification));
        }),
      );
    }),
  );
};

/**
 * The helpers of every module of the installed Effect packages, by `Module.helper` (with the
 * prefix of the package for those other than `effect`), read from the syntax tree of each
 * module: `dual` helpers with the arguments that make a call data-first, and unary helpers.
 */
export const installedHelpers = Effect.gen(function* () {
  const path = yield* Path.Path;
  const { aliased, listed } = yield* readPackages;

  const resolve = resolverOf(
    [
      ...Array.map(listed, ([, installed]) => {
        return installed;
      }),
      ...aliased,
    ],
    path,
  );

  return pipe(
    listed,
    Array.flatMap(([helperPackage, installed]) => {
      return helpersOfPackage(helperPackage, installed, resolve);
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
