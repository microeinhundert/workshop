import { Array, Function, Option, pipe, Result, type Schema, String, Tuple } from 'effect';

import { arrayOf, stringOf } from '#src/features/claude/model/claude-json.ts';
import { MANIFEST_FILE } from '#src/features/claude/model/claude-manifest.ts';
import { entryAt, type PackageEntry, type PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { resolvePath } from '#src/shared/model/package-path.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * A component path the manifest declares that names an entry of the plugin: the field and index it is declared at,
 * and the entry.
 */
export interface DeclaredPath {
  readonly entry: PackageEntry;
  readonly label: string;
}

/**
 * The paths a component field declares: the problems of each, and those that name an entry of the plugin.
 */
export interface DeclaredPaths {
  readonly diagnostics: readonly Diagnostic[];
  readonly paths: readonly DeclaredPath[];
}

/**
 * The string paths a component field holds with the label each is reported under: `commands` for one path,
 * `commands[1]` for the second of a list. An inline object or a value of the wrong type holds none.
 */
const pathValues = (json: Schema.JsonObject, field: string): readonly (readonly [string, string])[] => {
  const value = fieldOf(json, field);

  const single = pipe(
    Option.flatMap(value, stringOf),
    Option.map((path) => {
      return [Tuple.make(field, path)];
    }),
  );

  if (Option.isSome(single)) {
    return single.value;
  }

  return pipe(
    Option.flatMap(value, arrayOf),
    Option.map((items) => {
      return Array.flatMap(items, (item, index) => {
        return pipe(
          stringOf(item),
          Option.map((path) => {
            return Tuple.make(`${field}[${index}]`, path);
          }),
          Option.toArray,
        );
      });
    }),
    Option.getOrElse(Function.constant(Array.empty<readonly [string, string]>())),
  );
};

/**
 * Requires a declared path to start with `./`, hold no `..` segment and name an entry of the plugin: the entry, or the
 * problem.
 */
const requireDeclaredPath = (snapshot: PluginSnapshot, label: string, path: string): Result.Result<DeclaredPath, Diagnostic> => {
  if (!pipe(path, String.startsWith('./'))) {
    return Result.fail(failure('component_path_missing_root_prefix', MANIFEST_FILE, `${label} must start with ./: ${path}`));
  }

  if (Array.contains(String.split(path, '/'), '..')) {
    return Result.fail(failure('component_path_outside_plugin', MANIFEST_FILE, `${label} must not hold a .. segment: ${path}`));
  }

  return pipe(
    resolvePath('', path),
    Option.flatMap((resolved) => {
      return entryAt(snapshot, resolved);
    }),
    Option.map((entry) => {
      return {
        entry,
        label,
      };
    }),
    Result.fromOption(() => {
      return failure('component_path_not_found', MANIFEST_FILE, `${label} names a path the plugin does not hold: ${path}`);
    }),
  );
};

/**
 * Reads the paths a component field of the manifest declares, relative to the plugin root.
 */
export const declaredPaths = (snapshot: PluginSnapshot, json: Schema.JsonObject, field: string): DeclaredPaths => {
  const results = Array.map(pathValues(json, field), ([label, path]) => {
    return requireDeclaredPath(snapshot, label, path);
  });

  return {
    diagnostics: Array.getFailures(results),
    paths: Array.getSuccesses(results),
  };
};
