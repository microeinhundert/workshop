import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Array, Function, Option, pipe, Record, Schema, String } from 'effect';

/**
 * What the rules read of a package's `package.json`: its name, the packages of its `dependencies` and the files it
 * publishes.
 */
const Manifest = Schema.Struct({
  dependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  files: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  imports: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  name: Schema.optionalKey(Schema.String),
});

/**
 * Decodes the text of a `package.json`; none when it is no JSON or not a manifest.
 */
const decodeManifest = Schema.decodeUnknownOption(Schema.fromJsonString(Manifest));

/**
 * What the rules read of a package's manifest, ready to use.
 */
export interface Manifest {
  /**
   * The names of the package's dependencies.
   */
  readonly dependencies: readonly string[];
  /**
   * The package's subpath imports (`"#src/*": "./src/*"`), by pattern.
   */
  readonly imports: {
    readonly [pattern: string]: string;
  };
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
 * The name of a package, the names of its `dependencies` and its subpath imports, read from the `package.json` in its root; none when the
 * file cannot be read.
 */
export const packageManifest = (root: string): Option.Option<Manifest> => {
  return pipe(
    readText(join(root, 'package.json')),
    Option.flatMap(decodeManifest),
    Option.map((manifest) => {
      return {
        dependencies: Record.keys(manifest.dependencies ?? {}),
        imports: manifest.imports ?? {},
        name: manifest.name ?? '',
        shipsSource: shipsSource(manifest.files),
      };
    }),
  );
};
