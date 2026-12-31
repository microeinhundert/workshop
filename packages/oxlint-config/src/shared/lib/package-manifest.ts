import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Array, Function, Option, pipe, Predicate, Record, Schema, String } from 'effect';

/**
 * A manifest's map of dependencies, package name to range.
 */
const Dependencies = Schema.optionalKey(Schema.Record(Schema.String, Schema.String));

/**
 * What the rules read of a package's `package.json`: its name,
 * the packages it depends on by kind and the files it publishes.
 */
const Manifest = Schema.Struct({
  dependencies: Dependencies,
  devDependencies: Dependencies,
  exports: Schema.optionalKey(Schema.Json),
  files: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  imports: Schema.optionalKey(Schema.JsonObject),
  name: Schema.optionalKey(Schema.String),
  optionalDependencies: Dependencies,
  peerDependencies: Dependencies,
});

/**
 * Decodes the text of a `package.json`; none when it is no JSON or not a manifest.
 */
const decodeManifest = Schema.decodeOption(Schema.fromJsonString(Manifest));

/**
 * Whether a JSON value is an object. A copy of `isJsonObject` of
 * `@microeinhundert/effect-kit`: this package lints that one, so it cannot import it.
 */
const isJsonObject = Schema.is(Schema.JsonObject);

/**
 * Every file an `exports` map points at, under any condition (`browser`, `default`, …) or subpath.
 */
const exportTargets = (exports: Schema.Json | undefined): readonly string[] => {
  if (Predicate.isString(exports)) {
    return [exports];
  }

  if (isJsonObject(exports)) {
    return Array.flatMap(Record.values<string, Schema.Json>(exports), exportTargets);
  }

  return [];
};

/**
 * The built module `./dist/<name>.mjs` (or its `.d.mts`, `.js` and `.d.ts`) of a
 * package that publishes its build: it is built from `src/app/<name>.ts`, a folder
 * of the name a dash (`./dist/effect/cli.mjs` from `src/app/effect-cli.ts`).
 */
const BUILT_ENTRY = /^\.\/dist\/(?<name>.+?)(?:\.d\.mts|\.d\.ts|\.mjs|\.js)$/u;

/**
 * The module of `src/app/` an `exports` target stands for: the module itself, or the module a built
 * file in `dist/` is built from; a module of `tests/helpers/` stands for itself too, the `./testing`
 * entry that gives another package's tests the helpers of its own; none for any other target.
 */
const entryModule = (target: string): Option.Option<string> => {
  const path = pipe(target, String.replace(/^\.\//u, ''));

  if (pipe(path, String.startsWith('src/app/')) || pipe(path, String.startsWith('tests/helpers/'))) {
    return Option.some(path);
  }

  return pipe(
    target,
    String.match(BUILT_ENTRY),
    Option.flatMapNullishOr((match) => {
      return match.groups?.name;
    }),
    Option.map((name) => {
      return `src/app/${pipe(name, String.replaceAll('/', '-'))}.ts`;
    }),
  );
};

/**
 * The modules of `src/app/` the `exports` map stands for, as paths from the package's root: its entries.
 */
const entryModules = (exports: Schema.Json | undefined): readonly string[] => {
  return Array.flatMap(exportTargets(exports), (target) => {
    return Option.toArray(entryModule(target));
  });
};

/**
 * What the rules read of a package's manifest, ready to use.
 */
export interface Manifest {
  /**
   * The names of the package's dependencies.
   */
  readonly dependencies: readonly string[];
  /**
   * The modules of `src/app/` that the package's `exports` map stands for (pointing at them or at their build in
   * `dist/`), as paths from its root: the package's entries.
   */
  readonly entryModules: readonly string[];
  /**
   * The package's subpath imports (`"#src/*": "./src/*"`), by pattern.
   */
  readonly imports: {
    readonly [pattern: string]: string;
  };
  /**
   * The names of every package the manifest lists, whatever the kind of dependency.
   */
  readonly listed: readonly string[];
  /**
   * The name of the package.
   */
  readonly name: string;
  /**
   * Whether the package ships its `src/`.
   */
  readonly shipsSource: boolean;
}

/**
 * Whether a `files` list publishes the package's `src/`: every file does when the manifest lists none.
 */
const shipsSource = (files: readonly string[] | undefined): boolean => {
  return Option.match(Option.fromUndefinedOr(files), {
    onNone: Function.constTrue,
    onSome: Array.some((file) => {
      const path = pipe(file, String.replace(/^\.\//u, ''));

      return path === 'src' || pipe(path, String.startsWith('src/'));
    }),
  });
};

/**
 * The text of a file; none when it cannot be read.
 */
export const readText = Option.liftThrowable((path: string) => {
  return readFileSync(path, 'utf8');
});

/**
 * The name of a package, the names of the packages it depends on and its subpath imports,
 * read from the `package.json` in its root; none when the file cannot be read.
 */
export const packageManifest = (root: string): Option.Option<Manifest> => {
  return pipe(
    readText(join(root, 'package.json')),
    Option.flatMap(decodeManifest),
    Option.map((manifest) => {
      return {
        dependencies: Record.keys(manifest.dependencies ?? {}),
        entryModules: entryModules(manifest.exports),
        imports: Record.filter(manifest.imports ?? {}, Predicate.isString),
        listed: Array.flatMap([manifest.dependencies, manifest.devDependencies, manifest.optionalDependencies, manifest.peerDependencies], (dependencies = {}) => {
          return Record.keys(dependencies);
        }),
        name: manifest.name ?? '',
        shipsSource: shipsSource(manifest.files),
      };
    }),
  );
};
