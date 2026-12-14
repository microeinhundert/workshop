import { Array, Effect, Equal, FileSystem, Option, Path, pipe, Record, Schema, String, Tuple } from 'effect';

import { directoryFiles } from '#src/shared/api/directory-files.ts';
import { validationFailed } from '#src/shared/model/validation-failures.ts';

/**
 * The primary manifest, relative to the plugin root.
 */
const PRIMARY_MANIFEST = 'plugin.json';

/**
 * The manifest Codex reads, relative to the plugin root.
 */
const CODEX_MANIFEST = '.codex-plugin/plugin.json';

/**
 * The App binding, relative to the plugin root.
 */
const APP_BINDINGS = '.app.json';

/**
 * The manifests of the plugin deliverable, relative to the plugin root.
 */
export const MANIFEST_FILES: readonly string[] = [PRIMARY_MANIFEST, CODEX_MANIFEST, APP_BINDINGS];

/**
 * What validation reads of either plugin manifest: its identity, and what both state of the plugin's presentation.
 * The primary manifest holds the interface below its `com.openai` extension, the Codex manifest at its top.
 */
const PluginManifestSchema = Schema.Struct({
  author: Schema.optionalKey(Schema.Json),
  description: Schema.optionalKey(Schema.String),
  extensions: Schema.optionalKey(
    Schema.Struct({
      'com.openai': Schema.optionalKey(
        Schema.Struct({
          interface: Schema.optionalKey(Schema.JsonObject),
        }),
      ),
    }),
  ),
  interface: Schema.optionalKey(Schema.JsonObject),
  name: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
});

/**
 * What validation reads of a plugin manifest, as {@link PluginManifestSchema} decodes it.
 */
type PluginManifest = typeof PluginManifestSchema.Type;

/**
 * The opaque App identity stored in the plugin binding.
 */
const AppIdSchema = Schema.NonEmptyString.pipe(Schema.brand('AppId'));

/**
 * The App bindings declared by a plugin.
 */
const AppBindingsSchema = Schema.Struct({
  apps: Schema.Record(
    Schema.String,
    Schema.Struct({
      id: AppIdSchema,
    }),
  ),
});

/**
 * Decodes arbitrary JSON files before their domain fields are inspected.
 */
const decodeJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Decodes the fields validation reads of a plugin manifest.
 */
const decodeManifest = Schema.decodeUnknownEffect(PluginManifestSchema);

/**
 * Decodes the App bindings without inventing an absent binding.
 */
const decodeBindings = Schema.decodeUnknownEffect(AppBindingsSchema);

/**
 * Reads valid JSON, reporting its exact file when syntax is invalid.
 */
const readJson = Effect.fn('readJson')(
  function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;

    const text = yield* fileSystem.readFileString(file);

    return yield* decodeJson(text);
  },
  (effect, file) => {
    return Effect.catchTag(effect, 'SchemaError', () => {
      return Effect.fail(validationFailed(`${file} is not valid JSON`));
    });
  },
);

/**
 * Requires every JSON file outside installed dependencies to parse.
 */
const validateJson = Effect.fnUntraced(function* (root: string) {
  const files = yield* directoryFiles(root);
  yield* Effect.forEach(
    Array.filter(files, (file) => {
      return pipe(file, String.endsWith('.json'));
    }),
    (file) => {
      return readJson(file);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Reads the fields used from a named manifest through its boundary decoder.
 */
const readManifest = Effect.fnUntraced(function* (root: string, file: string) {
  const path = yield* Path.Path;
  const json = yield* readJson(path.join(root, file));

  return yield* decodeManifest(json).pipe(
    Effect.catchTag('SchemaError', (error) => {
      return Effect.fail(validationFailed(`${file} is not a valid manifest: ${error.message}`));
    }),
  );
});

/**
 * Resolves the binding owned by the exact plugin name.
 */
const readAppId = Effect.fnUntraced(function* (root: string, name: string) {
  const path = yield* Path.Path;
  const json = yield* readJson(path.join(root, APP_BINDINGS));

  const bindings = yield* decodeBindings(json).pipe(
    Effect.catchTag('SchemaError', () => {
      return Effect.fail(validationFailed('.app.json requires a nonempty id for every bound app'));
    }),
  );

  const binding = Record.get(bindings.apps, name);

  if (Option.isNone(binding)) {
    return yield* validationFailed(`.app.json binds no app for ${name}`);
  }

  return binding.value.id;
});

/**
 * The fields of the interface the two manifests state differently, a field only one states included. Each is read at
 * its own place only, the primary's below its `com.openai` extension and the Codex manifest's at its top, where the
 * plugin's own manifests hold it: an interface stated at the other place counts as none.
 */
const differingInterfaceFields = (primary: PluginManifest, codex: PluginManifest) => {
  const stated = primary.extensions?.['com.openai']?.interface ?? {};
  const restated = codex.interface ?? {};

  return Array.filter(Array.dedupe([...Record.keys(stated), ...Record.keys(restated)]), (field) => {
    return !Equal.equals(Record.get(stated, field), Record.get(restated, field));
  });
};

/**
 * What the two manifests disagree on, the first of: the name, the version, the description, the author and the
 * interface, with the fields that differ. Both restate these, and ChatGPT may show either.
 */
const disagreementOf = (primary: PluginManifest, codex: PluginManifest): Option.Option<string> => {
  const fields = differingInterfaceFields(primary, codex);

  return pipe(
    [
      Tuple.make(primary.name !== codex.name, `${PRIMARY_MANIFEST} (${primary.name}) and ${CODEX_MANIFEST} (${codex.name}) disagree on the name`),
      Tuple.make(primary.version !== codex.version, `${PRIMARY_MANIFEST} (${primary.version}) and ${CODEX_MANIFEST} (${codex.version}) disagree on the version`),
      Tuple.make(primary.description !== codex.description, `${PRIMARY_MANIFEST} and ${CODEX_MANIFEST} disagree on the description`),
      Tuple.make(!Equal.equals(primary.author, codex.author), `${PRIMARY_MANIFEST} and ${CODEX_MANIFEST} disagree on the author`),
      Tuple.make(Array.isReadonlyArrayNonEmpty(fields), `${PRIMARY_MANIFEST} and ${CODEX_MANIFEST} disagree on the interface (${Array.join(fields, ', ')})`),
    ],
    Array.findFirst(([isDisagreeing]) => {
      return isDisagreeing;
    }),
    Option.map(([, message]) => {
      return message;
    }),
  );
};

/**
 * Requires manifests that agree on the identity and the presentation both state, and a nonempty App binding for that
 * exact plugin name.
 */
export const validateManifests = Effect.fn('validateManifests')(function* (root: string) {
  yield* validateJson(root);
  const primary = yield* readManifest(root, PRIMARY_MANIFEST);
  const codex = yield* readManifest(root, CODEX_MANIFEST);
  const disagreement = disagreementOf(primary, codex);

  if (Option.isSome(disagreement)) {
    return yield* validationFailed(disagreement.value);
  }

  const appId = yield* readAppId(root, primary.name);

  return {
    appId,
    name: primary.name,
    version: primary.version,
  };
});
