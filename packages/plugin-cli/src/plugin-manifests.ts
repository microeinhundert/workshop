import { Array, Effect, FileSystem, Option, Path, Record, Schema, String } from 'effect';

import { directoryFiles } from '#src/directory-files.ts';
import { validationFailed } from '#src/validation-failed.ts';

/**
 * The shared identity fields consumed from both plugin manifests.
 */
const PluginIdentitySchema = Schema.Struct({
  name: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
});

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
 * Decodes the identity fields of a plugin manifest.
 */
const decodeIdentity = Schema.decodeUnknownEffect(PluginIdentitySchema);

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
 * Validates every JSON file, excluding installed dependencies, as the original plugin check did.
 */
const validateJson = Effect.fnUntraced(function* (root: string) {
  const files = yield* directoryFiles(root);
  yield* Effect.forEach(
    Array.filter(files, (file) => {
      return String.endsWith('.json')(file);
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
const readIdentity = Effect.fnUntraced(function* (root: string, file: string) {
  const path = yield* Path.Path;
  const json = yield* readJson(path.join(root, file));

  return yield* decodeIdentity(json);
});

/**
 * Resolves the binding owned by the exact plugin name.
 */
const readAppId = Effect.fnUntraced(function* (root: string, name: string) {
  const path = yield* Path.Path;
  const json = yield* readJson(path.join(root, '.app.json'));
  const bindings = yield* decodeBindings(json);
  const binding = Record.get(bindings.apps, name);

  if (Option.isNone(binding)) {
    return yield* validationFailed(`.app.json binds no app for ${name}`);
  }

  return binding.value.id;
});

/**
 * Requires matching manifest identities and a nonempty App binding for that exact plugin name.
 */
export const validateManifests = Effect.fn('validateManifests')(
  function* (root: string) {
    yield* validateJson(root);
    const primary = yield* readIdentity(root, 'plugin.json');
    const compatibility = yield* readIdentity(root, '.codex-plugin/plugin.json');

    if (primary.name !== compatibility.name || primary.version !== compatibility.version) {
      return yield* validationFailed('plugin.json and .codex-plugin/plugin.json must have matching names and versions');
    }

    const appId = yield* readAppId(root, primary.name);

    return {
      appId,
      ...primary,
    };
  },
  Effect.catchTag('SchemaError', () => {
    return Effect.fail(validationFailed('Invalid plugin manifest: nonempty name, version and App binding IDs are required'));
  }),
);
