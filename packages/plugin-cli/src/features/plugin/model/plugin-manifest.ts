import { Array, Function, Option, pipe, Record, Result, type Schema } from 'effect';

import { requireManifest } from '#src/features/plugin/model/manifest-file.ts';
import { emptyObject, objectField, type PluginLayout, readIdentity } from '#src/features/plugin/model/manifest-identity.ts';
import { entryAt, type PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { isJsonObject } from '#src/shared/model/encoded-text.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * The portable manifest, read by every host of the Agent Plugins standard.
 */
export const PORTABLE_MANIFEST = 'plugin.json';

/**
 * The compatibility manifest, which a plugin of the older layout declares its content in.
 */
export const CODEX_MANIFEST = '.codex-plugin/plugin.json';

/**
 * The JSON Schema a portable manifest declares.
 */
const PORTABLE_SCHEMA = 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json';

/**
 * The fields a portable manifest may hold.
 */
const PORTABLE_FIELDS: readonly string[] = ['$schema', 'author', 'description', 'extensions', 'homepage', 'keywords', 'license', 'name', 'repository', 'version'];

/**
 * The manifest a plugin is read from: its file and layout, its root object, the object holding the OpenAI fields
 * (`interface`, `apps`) and its name and version where they are valid.
 */
export interface PluginManifest {
  readonly file: string;
  readonly json: Schema.JsonObject;
  readonly layout: PluginLayout;
  readonly name: Option.Option<string>;
  readonly openai: Schema.JsonObject;
  readonly version: Option.Option<string>;
}

/**
 * What reading the manifests found: their problems and the manifest the plugin is read from, when one could be read.
 */
export interface ManifestCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly manifest: Option.Option<PluginManifest>;
}

/**
 * The codes a plugin manifest file reports.
 */
const MANIFEST_CODES = {
  malformed: 'plugin_manifest_json_malformed',
  notFile: 'plugin_manifest_not_file',
  notObject: 'plugin_manifest_root_not_object',
  unreadable: 'plugin_manifest_unreadable',
};

/**
 * No diagnostics.
 */
const noDiagnostics = Function.constant<readonly Diagnostic[]>([]);

/**
 * The problems of a portable manifest's `$schema`.
 */
const schemaDiagnostics = (json: Schema.JsonObject): readonly Diagnostic[] => {
  if (Option.contains(fieldOf(json, '$schema'), PORTABLE_SCHEMA)) {
    return [];
  }

  return [failure('plugin_schema_invalid', PORTABLE_MANIFEST, `$schema must be ${PORTABLE_SCHEMA}`)];
};

/**
 * The problems only a portable manifest has: a missing or other `$schema` and fields the schema does not define.
 */
const portableDiagnostics = (json: Schema.JsonObject): readonly Diagnostic[] => {
  const unknown = pipe(
    Record.keys<string, Schema.Json>(json),
    Array.difference(PORTABLE_FIELDS),
    Array.map((key) => {
      return failure('plugin_field_unsupported', PORTABLE_MANIFEST, `${key} is no field of the portable manifest; OpenAI fields go under extensions["com.openai"]`);
    }),
  );

  return [...schemaDiagnostics(json), ...unknown];
};

/**
 * Requires a portable manifest's `extensions["com.openai"]`, which holds its OpenAI fields, to be an object where it is
 * present, and gives that object.
 */
const requireOpenaiExtension = (json: Schema.JsonObject): Result.Result<Schema.JsonObject, Diagnostic> => {
  const extensions = fieldOf(json, 'extensions');

  if (Option.isSome(extensions) && !isJsonObject(extensions.value)) {
    return Result.fail(failure('plugin_extensions_wrong_type', PORTABLE_MANIFEST, 'extensions must be an object'));
  }

  const openai = fieldOf(objectField(json, 'extensions'), 'com.openai');

  if (Option.isSome(openai) && !isJsonObject(openai.value)) {
    return Result.fail(failure('plugin_openai_extension_wrong_type', PORTABLE_MANIFEST, 'extensions["com.openai"] must be an object'));
  }

  return Result.succeed(objectField(objectField(json, 'extensions'), 'com.openai'));
};

/**
 * Whether two manifests name the same plugin and version.
 */
const sameIdentity = (left: Schema.JsonObject, right: Schema.JsonObject) => {
  return Array.every(['name', 'version'], (key) => {
    return Option.getOrUndefined(fieldOf(left, key)) === Option.getOrUndefined(fieldOf(right, key));
  });
};

/**
 * The problems of the compatibility manifest beside a portable one: whether it can be read, and whether it names the
 * same plugin version.
 */
const codexAgreement = (snapshot: PluginSnapshot, manifest: PluginManifest): readonly Diagnostic[] => {
  const codex = requireManifest(snapshot, CODEX_MANIFEST, MANIFEST_CODES);

  if (Result.isFailure(codex)) {
    return [codex.failure];
  }

  if (Option.isNone(codex.success) || sameIdentity(codex.success.value, manifest.json)) {
    return [];
  }

  return [failure('codex_manifest_mismatch', CODEX_MANIFEST, `${CODEX_MANIFEST} must name the same plugin name and version as ${PORTABLE_MANIFEST}`)];
};

/**
 * The problems of where the compatibility manifest sits: `.codex-plugin` must be a folder and the manifest a file.
 */
const codexPlacement = (snapshot: PluginSnapshot): readonly Diagnostic[] => {
  const parent = entryAt(snapshot, '.codex-plugin');

  if (Option.isSome(parent) && parent.value.type !== 'directory') {
    return [failure('codex_manifest_parent_not_directory', '.codex-plugin', '.codex-plugin must be a folder')];
  }

  const manifest = entryAt(snapshot, CODEX_MANIFEST);

  if (Option.isSome(manifest) && manifest.value.type !== 'file') {
    return [failure('codex_manifest_path_not_file', CODEX_MANIFEST, `${CODEX_MANIFEST} must be a regular file`)];
  }

  return [];
};

/**
 * The problems of a layout's own fields, and the object holding its OpenAI fields: the root of a codex manifest, the
 * `extensions["com.openai"]` of a portable one.
 */
const layoutFields = (layout: PluginLayout, json: Schema.JsonObject) => {
  if (layout !== 'portable') {
    return {
      diagnostics: noDiagnostics(),
      openai: json,
    };
  }

  const openai = requireOpenaiExtension(json);

  return {
    diagnostics: [
      ...portableDiagnostics(json),
      ...Result.match(openai, {
        onFailure: Array.of,
        onSuccess: noDiagnostics,
      }),
    ],
    openai: Result.getOrElse(openai, emptyObject),
  };
};

/**
 * Reads a manifest of a layout: its problems and the manifest, when its file holds an object.
 */
const readLayout = (snapshot: PluginSnapshot, file: string, layout: PluginLayout): ManifestCheck => {
  const read = requireManifest(snapshot, file, MANIFEST_CODES);

  if (Result.isFailure(read)) {
    return {
      diagnostics: [read.failure],
      manifest: Option.none(),
    };
  }

  const json = Option.getOrElse(read.success, emptyObject);
  const identity = readIdentity(file, layout, json);
  const fields = layoutFields(layout, json);

  return {
    diagnostics: [...identity.diagnostics, ...fields.diagnostics],
    manifest: Option.some({
      file,
      json,
      layout,
      name: identity.name,
      openai: fields.openai,
      version: identity.version,
    }),
  };
};

/**
 * Reads a portable manifest, checking the compatibility manifest beside it when that one sits where it should.
 */
const readPortable = (snapshot: PluginSnapshot, placement: readonly Diagnostic[]): ManifestCheck => {
  const portable = readLayout(snapshot, PORTABLE_MANIFEST, 'portable');

  if (Array.isReadonlyArrayNonEmpty(placement) || Option.isNone(portable.manifest)) {
    return {
      diagnostics: [...placement, ...portable.diagnostics],
      manifest: portable.manifest,
    };
  }

  return {
    diagnostics: [...portable.diagnostics, ...codexAgreement(snapshot, portable.manifest.value)],
    manifest: portable.manifest,
  };
};

/**
 * Reads the manifest a plugin is read from: the portable `plugin.json` when the plugin has one, else the compatibility
 * manifest, and checks its identity.
 */
export const checkManifest = (snapshot: PluginSnapshot): ManifestCheck => {
  const placement = codexPlacement(snapshot);

  if (Option.isSome(entryAt(snapshot, PORTABLE_MANIFEST))) {
    return readPortable(snapshot, placement);
  }

  if (Array.isReadonlyArrayNonEmpty(placement)) {
    return {
      diagnostics: placement,
      manifest: Option.none(),
    };
  }

  if (Option.isSome(entryAt(snapshot, CODEX_MANIFEST))) {
    return readLayout(snapshot, CODEX_MANIFEST, 'codex');
  }

  return {
    diagnostics: [failure('plugin_manifest_missing', PORTABLE_MANIFEST, `The plugin needs a ${PORTABLE_MANIFEST} or a ${CODEX_MANIFEST}`)],
    manifest: Option.none(),
  };
};
