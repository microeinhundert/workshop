import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Option, pipe, Record, Schema } from 'effect';

/**
 * What the rules read of a package's `package.json`: its name and the packages of its `dependencies`.
 */
const Manifest = Schema.Struct({
  dependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  name: Schema.optionalKey(Schema.String),
});

/**
 * Decodes the text of a `package.json`; none when it is no JSON or not a manifest.
 */
const decodeManifest = Schema.decodeUnknownOption(Schema.fromJsonString(Manifest));

/**
 * The name of a package and the names of its `dependencies`.
 */
export interface Manifest {
  readonly dependencies: readonly string[];
  readonly name: string;
}

/**
 * The text of a file; none when it cannot be read.
 */
const readText = Option.liftThrowable((path: string) => {
  return readFileSync(path, 'utf8');
});

/**
 * The name of a package and the names of its `dependencies`, read from the `package.json` in its root; none when the
 * file cannot be read.
 */
export const packageManifest = (root: string): Option.Option<Manifest> => {
  return pipe(
    readText(join(root, 'package.json')),
    Option.flatMap(decodeManifest),
    Option.map((manifest) => {
      return {
        dependencies: Record.keys(manifest.dependencies ?? {}),
        name: manifest.name ?? '',
      };
    }),
  );
};
