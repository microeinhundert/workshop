import { Array, Effect, FileSystem, Option, pipe, Record, Schema, String } from 'effect';

import { failedWith } from '#src/shared/model/preparation-failures.ts';

/**
 * A section of a manifest that maps package names to versions.
 */
const DependenciesSchema = Schema.Record(Schema.String, Schema.String);

/**
 * The package names and versions of one section of a manifest.
 */
export type Dependencies = typeof DependenciesSchema.Type;

/**
 * A `package.json` as it is, every field kept: what the preparation rewrites and writes back.
 */
const ManifestJsonSchema = Schema.Record(Schema.String, Schema.Json);

/**
 * The fields of a `package.json` as written.
 */
export type ManifestJson = typeof ManifestJsonSchema.Type;

/**
 * The fields of a `package.json` the preparation reads; an absent section is `None`.
 */
const ManifestFieldsSchema = Schema.Struct({
  dependencies: Schema.OptionFromOptionalKey(DependenciesSchema),
  devDependencies: Schema.OptionFromOptionalKey(DependenciesSchema),
  name: Schema.String,
});

/**
 * A `package.json`: its fields as written and the ones the preparation reads.
 */
export interface PackageManifest {
  readonly fields: typeof ManifestFieldsSchema.Type;
  readonly json: ManifestJson;
}

/**
 * A manifest as the JSON text npm writes: indented by two spaces.
 */
const ManifestTextSchema = Schema.fromJsonString(ManifestJsonSchema, {
  space: 2,
});

/**
 * Decodes a manifest's text.
 */
const decodeManifestJson = Schema.decodeEffect(ManifestTextSchema);

/**
 * Decodes the fields the preparation reads from a manifest.
 */
const decodeManifestFields = Schema.decodeUnknownEffect(ManifestFieldsSchema);

/**
 * Encodes a manifest as text.
 */
const encodeManifest = Schema.encodeEffect(ManifestTextSchema);

/**
 * The scope every workspace package is published under.
 */
const STUDIO_SCOPE = '@microeinhundert/';

/**
 * The names of the workspace packages a dependency section lists, in its order.
 */
export const studioDependencies = (dependencies: Option.Option<Dependencies>) => {
  return pipe(dependencies, Option.getOrElse(Record.empty<string, string>), Record.keys, Array.filter(String.startsWith(STUDIO_SCOPE)));
};

/**
 * Reads and decodes the manifest at the given path.
 */
export const readManifest = Effect.fn('readManifest')(
  function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const text = yield* fileSystem.readFileString(file);
    const json = yield* decodeManifestJson(text);
    const fields = yield* decodeManifestFields(json);

    const manifest: PackageManifest = {
      fields,
      json,
    };

    return manifest;
  },
  (effect, file) => {
    return Effect.catchTag(effect, 'SchemaError', failedWith(`${file} is not a package manifest`));
  },
);

/**
 * Writes a manifest to the given path as npm does, with a final line break.
 */
export const writeManifest = Effect.fn('writeManifest')(
  function* (file: string, manifest: ManifestJson) {
    const fileSystem = yield* FileSystem.FileSystem;
    const text = yield* encodeManifest(manifest);

    yield* fileSystem.writeFileString(file, `${text}\n`);
  },
  (effect, file) => {
    return Effect.catchTag(effect, 'SchemaError', failedWith(`Could not encode ${file}`));
  },
);
