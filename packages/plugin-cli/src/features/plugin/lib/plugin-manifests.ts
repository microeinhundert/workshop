import { Array, Effect, FileSystem, Option, Path, pipe, Record, Schema, String, Struct } from 'effect';

import { directoryFiles } from '#src/shared/api/directory-files.ts';
import { validationFailed } from '#src/shared/model/validation-failures.ts';

/**
 * The portable manifest every plugin has, relative to the plugin root.
 */
const MANIFEST = 'plugin.json';

/**
 * The optional compatibility manifest, which restates the portable manifest's identity for older hosts.
 */
const COMPATIBILITY_MANIFEST = '.codex-plugin/plugin.json';

/**
 * The optional binding of the plugin to apps registered with its host.
 */
const APP_BINDINGS = '.app.json';

/**
 * The optional declaration of the MCP servers the plugin connects.
 */
const MCP_SERVERS = 'mcp.json';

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
 * The MCP servers declared by a plugin, each reached at a URL.
 */
const McpServersSchema = Schema.Struct({
  mcpServers: Schema.Record(
    Schema.String,
    Schema.Struct({
      url: Schema.String.check(
        Schema.isStartingWith('https://', {
          message: 'every MCP server must be reached over https',
        }),
      ),
    }),
  ).check(
    Schema.isMinProperties(1, {
      message: 'declare at least one MCP server',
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
 * Decodes the MCP server declarations.
 */
const decodeServers = Schema.decodeUnknownEffect(McpServersSchema);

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
    return Effect.catchTag(effect, 'SchemaError', (error) => {
      return Effect.fail(validationFailed(`${file} is not valid JSON: ${error.message}`));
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
 * Reads a plugin-relative JSON file when the plugin has it.
 */
const readOptionalJson = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const absolute = path.join(root, file);
  const exists = yield* fileSystem.exists(absolute);

  if (!exists) {
    return Option.none();
  }

  const json = yield* readJson(absolute);

  return Option.some(json);
});

/**
 * Reads the fields used from a named manifest through its boundary decoder.
 */
const decodeManifest = (file: string, json: Schema.Json) => {
  return decodeIdentity(json).pipe(
    Effect.catchTag('SchemaError', (error) => {
      return Effect.fail(validationFailed(`${file} requires a nonempty name and version: ${error.message}`));
    }),
  );
};

/**
 * Reads the portable manifest's identity.
 */
const readIdentity = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;
  const json = yield* readJson(path.join(root, MANIFEST));

  return yield* decodeManifest(MANIFEST, json);
});

/**
 * Checks that the compatibility manifest, when the plugin has one, restates the portable manifest's name and version.
 */
const checkAgreement = Effect.fnUntraced(function* (root: string, primary: typeof PluginIdentitySchema.Type) {
  const json = yield* readOptionalJson(root, COMPATIBILITY_MANIFEST);

  if (Option.isNone(json)) {
    return yield* Effect.void;
  }

  const compatibility = yield* decodeManifest(COMPATIBILITY_MANIFEST, json.value);

  if (primary.name !== compatibility.name) {
    return yield* validationFailed(`${MANIFEST} (${primary.name}) and ${COMPATIBILITY_MANIFEST} (${compatibility.name}) disagree on the name`);
  }

  if (primary.version !== compatibility.version) {
    return yield* validationFailed(`${MANIFEST} (${primary.version}) and ${COMPATIBILITY_MANIFEST} (${compatibility.version}) disagree on the version`);
  }

  return yield* Effect.void;
});

/**
 * Resolves the binding owned by the exact plugin name, when the plugin binds apps.
 */
const readAppId = Effect.fnUntraced(function* (root: string, name: string) {
  const json = yield* readOptionalJson(root, APP_BINDINGS);

  if (Option.isNone(json)) {
    return Option.none();
  }

  const bindings = yield* decodeBindings(json.value).pipe(
    Effect.catchTag('SchemaError', (error) => {
      return Effect.fail(validationFailed(`${APP_BINDINGS} requires a nonempty id for every bound app: ${error.message}`));
    }),
  );

  const binding = Record.get(bindings.apps, name);

  if (Option.isNone(binding)) {
    return yield* validationFailed(`${APP_BINDINGS} binds no app for ${name}`);
  }

  return Option.some(binding.value.id);
});

/**
 * Decodes the declared MCP servers into name and server pairs.
 */
const decodeServerEntries = (json: Schema.Json) => {
  return decodeServers(json).pipe(
    Effect.map((declared) => {
      return Record.toEntries(declared.mcpServers);
    }),
    Effect.catchTag('SchemaError', (error) => {
      return Effect.fail(validationFailed(`${MCP_SERVERS} is invalid: ${error.message}`));
    }),
  );
};

/**
 * Reads the names of the MCP servers the plugin declares, each reached over HTTPS, when the plugin declares any.
 */
const readMcpServers = Effect.fnUntraced(function* (root: string) {
  const json = yield* readOptionalJson(root, MCP_SERVERS);

  if (Option.isNone(json)) {
    return [];
  }

  const servers = yield* decodeServerEntries(json.value);

  return Array.map(servers, ([name]) => {
    return name;
  });
});

/**
 * Reads what the plugin connects: an App binding for its exact name, MCP servers reached over HTTPS, or both, and fails
 * when it connects nothing.
 */
const readConnections = Effect.fnUntraced(function* (root: string, name: string) {
  const appId = yield* readAppId(root, name);
  const mcpServers = yield* readMcpServers(root);

  if (Option.isNone(appId) && Array.isArrayEmpty(mcpServers)) {
    return yield* validationFailed(`The plugin connects nothing: bind an app in ${APP_BINDINGS} or declare an MCP server in ${MCP_SERVERS}`);
  }

  return {
    appId,
    mcpServers,
  };
});

/**
 * Requires a portable manifest, a compatibility manifest that agrees with it where there is one, and a connection: an
 * App binding for that exact plugin name, MCP servers reached over HTTPS, or both.
 */
export const validateManifests = Effect.fn('validateManifests')(function* (root: string) {
  yield* validateJson(root);
  const identity = yield* readIdentity(root);
  yield* checkAgreement(root, identity);
  const connections = yield* readConnections(root, identity.name);

  return Struct.assign(connections, identity);
});
