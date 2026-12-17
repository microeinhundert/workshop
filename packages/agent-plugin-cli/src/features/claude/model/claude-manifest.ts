import { Array, Function, Match, Option, pipe, Predicate, Result, Schema, String } from 'effect';

import { entriesOf, isStringOrStrings, objectOf, stringOf, typeName } from '#src/features/claude/model/claude-json.ts';
import { ABSOLUTE_URL, EXPERIMENTAL_FIELDS, fieldFailure, LISTING_URL_FIELDS, MARKETPLACE_FIELDS, METADATA_FIELDS, readName, SEMVER, typeDiagnostics } from '#src/features/claude/model/manifest-fields.ts';
import type { Target } from '#src/features/plugin/model/check-options.ts';
import { requireManifest } from '#src/features/plugin/model/json-file.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure, warning } from '#src/shared/model/diagnostic.ts';
import { requireFields } from '#src/shared/model/json-shape.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * The manifest that marks a Claude Code plugin.
 */
export const MANIFEST_FILE = '.claude-plugin/plugin.json';

/**
 * The fields that name a plugin's components, each checked by the component rules.
 */
export const COMPONENT_FIELDS: readonly string[] = ['agents', 'commands', 'hooks', 'lspServers', 'mcpServers', 'outputStyles', 'skills'];

/**
 * A Claude Code manifest that could be read: its root object and its name and version where they are valid. A plugin
 * without a manifest has an empty one.
 */
export interface ClaudeManifest {
  readonly json: Schema.JsonObject;
  readonly name: Option.Option<string>;
  readonly version: Option.Option<string>;
}

/**
 * What reading the manifest found: its problems and the manifest, when it could be read.
 */
export interface ManifestCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly manifest: Option.Option<ClaudeManifest>;
}

/**
 * The codes of a manifest that cannot be read.
 */
const MANIFEST_CODES = {
  malformed: 'manifest_json_malformed',
  notFile: 'manifest_not_file',
  notObject: 'manifest_wrong_type',
  unreadable: 'manifest_unreadable',
};

/**
 * The warning of a metadata field a listing should have.
 */
const missingDiagnostics = (json: Schema.JsonObject, field: string, message: string): readonly Diagnostic[] => {
  if (Option.isSome(fieldOf(json, field))) {
    return [];
  }

  return [warning(`manifest_${field}_missing`, MANIFEST_FILE, message)];
};

/**
 * The author object: a string name, and a string email and URL where given.
 */
const AuthorSchema = Schema.Struct({
  email: Schema.optionalKey(Schema.String),
  name: Schema.String,
  url: Schema.optionalKey(Schema.String),
});

/**
 * Checks an author object against its schema.
 */
const checkAuthor = requireFields(AuthorSchema);

/**
 * The problem of an author field that is missing or of the wrong type.
 */
const authorFailure = (field: string) => {
  if (field !== 'name') {
    return fieldFailure(MANIFEST_FILE, `author.${field}`, 'must be a string');
  }

  return failure('manifest_author_name_missing', MANIFEST_FILE, 'author.name is required and must be a string');
};

/**
 * The problems of the author: an object with a string name, and a string email and URL where given.
 */
const authorDiagnostics = (json: Schema.JsonObject): readonly Diagnostic[] => {
  return Option.match(fieldOf(json, 'author'), {
    onNone: () => {
      return [warning('manifest_author_missing', MANIFEST_FILE, 'author is missing; name who made the plugin')];
    },
    onSome: (value) => {
      return Option.match(objectOf(value), {
        onNone: () => {
          return [fieldFailure(MANIFEST_FILE, 'author', `must be an object with a name, not ${typeName(value)}`)];
        },
        onSome: (author) => {
          return Result.match(
            checkAuthor(author, (path) => {
              return authorFailure(Array.join(path, '.'));
            }),
            {
              onFailure: Function.identity,
              onSuccess: Function.constant([]),
            },
          );
        },
      });
    },
  });
};

/**
 * The problems of a version: a warning for one that is no semantic version, which Claude Code compares to update.
 */
const versionDiagnostics = (json: Schema.JsonObject): readonly Diagnostic[] => {
  return pipe(
    Option.flatMap(fieldOf(json, 'version'), stringOf),
    Option.filter((version) => {
      return !SEMVER.test(version);
    }),
    Option.map((version) => {
      return warning('manifest_version_not_semver', MANIFEST_FILE, `version should be a semantic version such as 1.0.0, not ${version}`);
    }),
    Option.toArray,
  );
};

/**
 * The problem of a homepage that is no absolute URL.
 */
const homepageDiagnostics = (json: Schema.JsonObject): readonly Diagnostic[] => {
  return pipe(
    Option.flatMap(fieldOf(json, 'homepage'), stringOf),
    Option.filter((homepage) => {
      return !ABSOLUTE_URL.test(homepage);
    }),
    Option.map((homepage) => {
      return failure('manifest_homepage_not_url', MANIFEST_FILE, `homepage must be an absolute URL, not ${homepage}`);
    }),
    Option.toArray,
  );
};

/**
 * The warnings of fields Claude Code does not read from a plugin manifest.
 */
const fieldNameDiagnostics = (json: Schema.JsonObject): readonly Diagnostic[] => {
  return Array.flatMap(entriesOf(json), ([field]) => {
    if (Array.contains(METADATA_FIELDS, field) || Array.contains(COMPONENT_FIELDS, field)) {
      return [];
    }

    if (Array.contains(MARKETPLACE_FIELDS, field)) {
      return [warning('manifest_field_misplaced', MANIFEST_FILE, `${field} belongs in the marketplace entry, not in the plugin manifest; Claude Code ignores it here`)];
    }

    if (Array.contains(EXPERIMENTAL_FIELDS, field)) {
      return [warning('manifest_field_experimental', MANIFEST_FILE, `${field} is experimental and read only where Claude Code enables it`)];
    }

    return [warning('manifest_field_unknown', MANIFEST_FILE, `${field} is not a manifest field; Claude Code ignores it`)];
  });
};

/**
 * The warnings of listing URLs that are not on HTTPS, which the plugin directory asks for.
 */
const listingUrlDiagnostics = (json: Schema.JsonObject, target: Target): readonly Diagnostic[] => {
  if (target !== 'submission') {
    return [];
  }

  return Array.flatMap(LISTING_URL_FIELDS, (field) => {
    return pipe(
      Option.flatMap(fieldOf(json, field), stringOf),
      Option.filter(Predicate.not(String.startsWith('https://'))),
      Option.map((url) => {
        return warning('listing_url_scheme', MANIFEST_FILE, `${field} should be an https:// URL for the plugin directory, not ${url}`);
      }),
      Option.toArray,
    );
  });
};

/**
 * The component fields that may also hold an inline object.
 */
const INLINE_FIELDS: readonly string[] = ['hooks', 'lspServers', 'mcpServers'];

/**
 * Whether a component field holds an inline object where it may.
 */
const isInlineForm = (field: string, value: Schema.Json) => {
  if (!Array.contains(INLINE_FIELDS, field)) {
    return false;
  }

  return Option.isSome(objectOf(value));
};

/**
 * The problems of the component fields' form: a list of paths as a string or an array of strings, and for hooks, MCP
 * and LSP servers also an inline object. The paths themselves are the component rules' to check.
 */
const componentFormDiagnostics = (json: Schema.JsonObject): readonly Diagnostic[] => {
  return Array.flatMap(COMPONENT_FIELDS, (field) => {
    return pipe(
      fieldOf(json, field),
      Option.filter((value) => {
        return !isInlineForm(field, value) && !isStringOrStrings(value);
      }),
      Option.map((value) => {
        const form = Array.contains(INLINE_FIELDS, field) ? 'a path, an array of paths or an object' : 'a path or an array of paths';

        return fieldFailure(MANIFEST_FILE, field, `must be ${form}, not ${typeName(value)}`);
      }),
      Option.toArray,
    );
  });
};

/**
 * Checks a manifest object against what Claude Code reads.
 */
const checkJson = (json: Schema.JsonObject, target: Target): ManifestCheck => {
  const name = readName(MANIFEST_FILE, json);

  return {
    diagnostics: [
      ...name.diagnostics,
      ...typeDiagnostics(MANIFEST_FILE, json),
      ...missingDiagnostics(json, 'version', 'version is missing; add a semantic version such as 1.0.0 so updates are picked up'),
      ...missingDiagnostics(json, 'description', 'description is missing; say what the plugin does'),
      ...authorDiagnostics(json),
      ...versionDiagnostics(json),
      ...homepageDiagnostics(json),
      ...fieldNameDiagnostics(json),
      ...componentFormDiagnostics(json),
      ...listingUrlDiagnostics(json, target),
    ],
    manifest: Option.some({
      json,
      name: name.name,
      version: Option.flatMap(fieldOf(json, 'version'), stringOf),
    }),
  };
};

/**
 * The check of a plugin without a manifest: Claude Code loads it from its folder's default layout, under the folder's
 * name, but the plugin directory refuses it.
 */
const missingManifest = (target: Target): ManifestCheck => {
  return {
    diagnostics: Match.value(target).pipe(
      Match.when('package', () => {
        return [warning('manifest_missing', MANIFEST_FILE, `${MANIFEST_FILE} is missing; Claude Code names the plugin after its folder`)];
      }),
      Match.when('submission', () => {
        return [failure('manifest_missing', MANIFEST_FILE, `${MANIFEST_FILE} is required for the plugin directory`)];
      }),
      Match.exhaustive,
    ),
    manifest: Option.some({
      json: {},
      name: Option.none(),
      version: Option.none(),
    }),
  };
};

/**
 * Reads and checks `.claude-plugin/plugin.json`: the manifest's problems, and the manifest unless it could not be
 * read.
 */
export const checkClaudeManifest = (snapshot: PluginSnapshot, target: Target): ManifestCheck => {
  return Result.match(requireManifest(snapshot, MANIFEST_FILE, MANIFEST_CODES), {
    onFailure: (diagnostic) => {
      return {
        diagnostics: [diagnostic],
        manifest: Option.none(),
      };
    },
    onSuccess: Option.match({
      onNone: () => {
        return missingManifest(target);
      },
      onSome: (json) => {
        return checkJson(json, target);
      },
    }),
  });
};
