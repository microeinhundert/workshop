import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe, Result, Schema, String } from 'effect';

import { stringOf, typeName } from '#src/features/claude/model/claude-json.ts';
import { type Diagnostic, failure, warning } from '#src/shared/model/diagnostic.ts';
import { requireFields } from '#src/shared/model/json-shape.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * The metadata fields Claude Code reads from a manifest beside the component fields.
 */
export const METADATA_FIELDS: readonly string[] = [
  '$schema',
  'author',
  'channels',
  'dependencies',
  'description',
  'displayName',
  'experimental',
  'homepage',
  'icon',
  'keywords',
  'license',
  'name',
  'network',
  'privacyPolicyUrl',
  'repository',
  'settings',
  'userConfig',
  'version',
];

/**
 * The fields that belong in a marketplace entry, not in the plugin's own manifest.
 */
export const MARKETPLACE_FIELDS: readonly string[] = ['category', 'source', 'strict', 'tags'];

/**
 * The fields Claude Code reads only behind an experimental setting.
 */
export const EXPERIMENTAL_FIELDS: readonly string[] = ['monitors', 'themes'];

/**
 * The names Claude Code keeps for its own plugins.
 */
export const RESERVED_NAMES: readonly string[] = ['anthropic', 'anthropics', 'claude', 'claude-code', 'claude-mods'];

/**
 * The prefixes Claude Code keeps for its own plugins.
 */
export const RESERVED_PREFIXES: readonly string[] = ['anthropic-', 'anthropics-', 'claude-', 'cc-plugin-'];

/**
 * A kebab-case name: lowercase letters and digits in words joined by single hyphens.
 */
export const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

/**
 * A semantic version: three numbers with an optional pre-release and build.
 */
export const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u;

/**
 * An absolute URL with a scheme.
 */
export const ABSOLUTE_URL = /^[a-z][a-z0-9+.-]*:\/\/\S+$/iu;

/**
 * The URL fields of a listing, which the plugin directory wants on HTTPS.
 */
export const LISTING_URL_FIELDS: readonly string[] = ['homepage', 'privacyPolicyUrl', 'repository'];

/**
 * The fields of a manifest that must hold a given type where present: strings, objects, a list of strings and a list.
 */
const ManifestFieldsSchema = Schema.Struct({
  $schema: Schema.optionalKey(Schema.String),
  channels: Schema.optionalKey(Schema.Array(Schema.Json)),
  dependencies: Schema.optionalKey(Schema.JsonObject),
  description: Schema.optionalKey(Schema.String),
  displayName: Schema.optionalKey(Schema.String),
  experimental: Schema.optionalKey(Schema.JsonObject),
  homepage: Schema.optionalKey(Schema.String),
  icon: Schema.optionalKey(Schema.String),
  keywords: Schema.optionalKey(Schema.Array(Schema.String)),
  license: Schema.optionalKey(Schema.String),
  network: Schema.optionalKey(Schema.JsonObject),
  privacyPolicyUrl: Schema.optionalKey(Schema.String),
  repository: Schema.optionalKey(Schema.String),
  settings: Schema.optionalKey(Schema.JsonObject),
  userConfig: Schema.optionalKey(Schema.JsonObject),
  version: Schema.optionalKey(Schema.String),
});

/**
 * How a message names the form of each field that holds more than a string.
 */
const FIELD_FORMS = LookupTable.make({
  channels: 'an array',
  dependencies: 'an object',
  experimental: 'an object',
  keywords: 'an array of strings',
  network: 'an object',
  settings: 'an object',
  userConfig: 'an object',
});

/**
 * A manifest problem at a field.
 */
export const fieldFailure = (file: string, field: string, message: string) => {
  return failure(`manifest_${pipe(field, String.replace('$', ''), String.camelToSnake)}_wrong_type`, file, `${field} ${message}`);
};

/**
 * Whether a name is one Claude Code keeps for its own plugins.
 */
const isReserved = (name: string) => {
  return (
    Array.contains(RESERVED_NAMES, name) ||
    Array.some(RESERVED_PREFIXES, (prefix) => {
      return pipe(name, String.startsWith(prefix));
    })
  );
};

/**
 * The problems of a manifest name Claude Code reads: an error for one it cannot install under, a warning for one it
 * installs but that breaks the conventions.
 */
const nameTextDiagnostics = (file: string, name: string): readonly Diagnostic[] => {
  if (String.isEmpty(String.trim(name))) {
    return [failure('manifest_name_empty', file, 'name must not be empty')];
  }

  if (/\s/u.test(name)) {
    return [failure('manifest_name_has_whitespace', file, `name must not hold spaces: ${name}`)];
  }

  if (isReserved(name)) {
    return [failure('manifest_name_reserved', file, `name ${name} is reserved for Anthropic's own plugins`)];
  }

  return [
    ...(KEBAB_CASE.test(name) ? [] : [warning('manifest_name_not_kebab_case', file, `name should be kebab-case (lowercase letters, digits and hyphens): ${name}`)]),
    ...(pipe(name, String.toLowerCase, String.includes('claude')) ? [warning('manifest_name_mentions_claude', file, `name should not hold "claude", which reads as an Anthropic plugin: ${name}`)] : []),
  ];
};

/**
 * What reading the manifest name found: its problems, and the name when Claude Code can install the plugin under it.
 */
export interface ManifestName {
  readonly diagnostics: readonly Diagnostic[];
  readonly name: Option.Option<string>;
}

/**
 * A manifest name that Claude Code cannot install the plugin under, with the problems.
 */
const unnamed = (diagnostics: readonly Diagnostic[]): ManifestName => {
  return {
    diagnostics,
    name: Option.none(),
  };
};

/**
 * Reads the manifest name: its problems, and the name when Claude Code can install the plugin under it.
 */
export const readName = (file: string, json: Schema.JsonObject): ManifestName => {
  const value = fieldOf(json, 'name');

  if (Option.isNone(value)) {
    return unnamed([failure('manifest_name_missing', file, 'name is required')]);
  }

  const name = stringOf(value.value);

  if (Option.isNone(name)) {
    return unnamed([fieldFailure(file, 'name', `must be a string, not ${typeName(value.value)}`)]);
  }

  const diagnostics = nameTextDiagnostics(file, name.value);

  if (
    Array.some(diagnostics, (diagnostic) => {
      return diagnostic.severity === 'error';
    })
  ) {
    return unnamed(diagnostics);
  }

  return {
    diagnostics,
    name,
  };
};

/**
 * The message of a field of the wrong type: the form it must have and the type it has.
 */
const wrongTypeMessage = (field: string, value: Option.Option<Schema.Json>) => {
  const form = Option.getOrElse(FIELD_FORMS.lookup(field), Function.constant('a string'));

  return `must be ${form}, not ${Option.match(value, {
    onNone: Function.constant('missing'),
    onSome: typeName,
  })}`;
};

/**
 * The checks of the fields that must hold a string, an object, or a list of strings: one problem per field.
 */
const checkFields = requireFields(ManifestFieldsSchema);

/**
 * The problems of the fields that must hold a string, an object, or a list of strings.
 */
export const typeDiagnostics = (file: string, json: Schema.JsonObject): readonly Diagnostic[] => {
  return Result.match(
    checkFields(json, (path) => {
      const field = Option.getOrElse(Array.head(path), Function.constant(''));

      return fieldFailure(file, field, wrongTypeMessage(field, fieldOf(json, field)));
    }),
    {
      onFailure: (diagnostics) => {
        return Array.dedupeWith(diagnostics, (left, right) => {
          return left.code === right.code;
        });
      },
      onSuccess: Function.constant([]),
    },
  );
};
