import { Array, Option, pipe, Predicate, Record, Result, type Schema, Tuple } from 'effect';

import type { Target } from '#src/features/plugin/model/check-options.ts';
import { requireManifest } from '#src/features/plugin/model/manifest-file.ts';
import { emptyObject } from '#src/features/plugin/model/manifest-identity.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure, warning } from '#src/shared/model/diagnostic.ts';
import { isJsonObject } from '#src/shared/model/encoded-text.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * The registered MCP servers a plugin binds, by id, and the problems found in its bindings.
 */
export interface AppCheck {
  readonly apps: readonly string[];
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * The id of a registered MCP server.
 */
const APP_ID = /^(?:asdk_app_|connector_|templated_apps_)[A-Za-z0-9][A-Za-z0-9_-]*$/u;

/**
 * The codes of a bindings file that cannot be read.
 */
const APP_CODES = {
  malformed: 'app_manifest_json_malformed',
  notFile: 'plugin_apps_path_not_file',
  notObject: 'app_manifest_wrong_type',
  unreadable: 'app_manifest_unreadable',
};

/**
 * The true-or-false flags an entry may hold.
 */
const FLAGS = Tuple.make('optional', 'required');

/**
 * The problems of an entry's optional true-or-false flags.
 */
const flagDiagnostics = (file: string, alias: string, entry: Schema.JsonObject): readonly Diagnostic[] => {
  return Array.flatMap(FLAGS, (flag) => {
    return pipe(
      fieldOf(entry, flag),
      Option.filter(Predicate.not(Predicate.isBoolean)),
      Option.map(() => {
        return failure(`app_entry_${flag}_wrong_type`, file, `apps.${alias}.${flag} must be true or false`);
      }),
      Option.toArray,
    );
  });
};

/**
 * Requires an entry's id to name a registered MCP server.
 */
const requireAppId = (file: string, alias: string, entry: Schema.JsonObject): Result.Result<string, Diagnostic> => {
  const id = fieldOf(entry, 'id');

  if (Option.isNone(id)) {
    return Result.fail(failure('app_id_missing', file, `apps.${alias}.id is required`));
  }

  if (!Predicate.isString(id.value)) {
    return Result.fail(failure('app_id_wrong_type', file, `apps.${alias}.id must be a string`));
  }

  if (!APP_ID.test(id.value)) {
    return Result.fail(failure('app_id_format', file, `apps.${alias}.id must start with asdk_app_, connector_ or templated_apps_ and go on with letters, digits, _ and -, not ${id.value}`));
  }

  return Result.succeed(id.value);
};

/**
 * Checks one entry, giving its id when the id is valid.
 */
const entryCheck = (file: string, alias: string, entry: Schema.Json): AppCheck => {
  if (!isJsonObject(entry)) {
    return {
      apps: [],
      diagnostics: [failure('app_entry_wrong_type', file, `apps.${alias} must be an object`)],
    };
  }

  const id = requireAppId(file, alias, entry);

  return {
    apps: pipe(id, Result.getSuccess, Option.toArray),
    diagnostics: [...pipe(id, Result.getFailure, Option.toArray), ...flagDiagnostics(file, alias, entry)],
  };
};

/**
 * Warns about every id that more than one entry references.
 */
const duplicateDiagnostics = (file: string, ids: readonly string[]): readonly Diagnostic[] => {
  return pipe(
    ids,
    Array.filter((id, index) => {
      return pipe(ids, Array.take(index), Array.contains(id));
    }),
    Array.dedupe,
    Array.map((id) => {
      return warning('duplicate_app_reference', file, `${id} is referenced more than once and counts as one server`);
    }),
  );
};

/**
 * Checks the entries of a bindings file that holds an object.
 */
const entriesCheck = (file: string, json: Schema.JsonObject): AppCheck => {
  const entries = fieldOf(json, 'apps');

  if (Option.isNone(entries) || !isJsonObject(entries.value)) {
    const code = Option.isNone(entries) ? 'app_entries_missing' : 'app_entries_wrong_type';

    return {
      apps: [],
      diagnostics: [failure(code, file, 'apps must be an object of server entries')],
    };
  }

  const checks = Array.map(Record.toEntries(entries.value), ([alias, entry]) => {
    return entryCheck(file, alias, entry);
  });

  const ids = Array.flatMap(checks, (check) => {
    return check.apps;
  });

  return {
    apps: Array.dedupe(ids),
    diagnostics: [
      ...Array.flatMap(checks, (check) => {
        return check.diagnostics;
      }),
      ...duplicateDiagnostics(file, ids),
    ],
  };
};

/**
 * The bindings a public submission must leave out: the directory publishes no references to registered servers.
 */
const submissionDiagnostics = (file: string, target: Target): readonly Diagnostic[] => {
  if (target !== 'submission') {
    return [];
  }

  return [failure('app_configuration_excluded', file, `Remove apps and ${file} from a submission and declare remote servers in the MCP manifest`)];
};

/**
 * Checks the file that binds the plugin to registered MCP servers.
 */
export const checkApps = (snapshot: PluginSnapshot, file: string, target: Target): AppCheck => {
  const read = requireManifest(snapshot, file, APP_CODES);

  if (Result.isFailure(read)) {
    return {
      apps: [],
      diagnostics: [read.failure],
    };
  }

  const check = entriesCheck(file, Option.getOrElse(read.success, emptyObject));

  return {
    apps: check.apps,
    diagnostics: [...check.diagnostics, ...submissionDiagnostics(file, target)],
  };
};
