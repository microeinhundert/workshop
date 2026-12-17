import { Array, Option, pipe, Result, type Schema, String } from 'effect';

import { objectOf } from '#src/features/claude/model/claude-json.ts';
import { MANIFEST_FILE } from '#src/features/claude/model/claude-manifest.ts';
import { type DeclaredPath, declaredPaths } from '#src/features/claude/model/component-paths.ts';
import { requireManifest } from '#src/features/plugin/model/json-file.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * Where one kind of JSON configuration is found: the prefix of its codes, the manifest field that declares it and the
 * file Claude Code reads by default.
 */
export interface ConfigKind {
  readonly code: string;
  readonly field: string;
  readonly file: string;
}

/**
 * One JSON object of configuration: from a file, or written inline in the manifest's field.
 */
export interface ConfigSource {
  readonly file: string;
  readonly json: Schema.JsonObject;
  readonly origin: 'file' | 'inline';
}

/**
 * The configuration of one kind a plugin holds, and the problems of reading it.
 */
export interface ConfigSources {
  readonly diagnostics: readonly Diagnostic[];
  readonly sources: readonly ConfigSource[];
}

/**
 * Reads the JSON object of a configuration file, none when the plugin has no entry at the path.
 */
const requireFile = (snapshot: PluginSnapshot, kind: ConfigKind, path: string): Result.Result<Option.Option<ConfigSource>, Diagnostic> => {
  const codes = {
    malformed: `${kind.code}_json_malformed`,
    notFile: `${kind.code}_not_file`,
    notObject: `${kind.code}_wrong_type`,
    unreadable: `${kind.code}_unreadable`,
  };

  return Result.map(
    requireManifest(snapshot, path, codes),
    Option.map((json): ConfigSource => {
      return {
        file: path,
        json,
        origin: 'file',
      };
    }),
  );
};

/**
 * Reads the file a declared path names, which must be a JSON file.
 */
const requireDeclared = (snapshot: PluginSnapshot, kind: ConfigKind, declared: DeclaredPath): Result.Result<Option.Option<ConfigSource>, Diagnostic> => {
  if (declared.entry.type === 'directory' || !pipe(declared.entry.path, String.endsWith('.json'))) {
    return Result.fail(failure(`${kind.code}_path_not_json`, MANIFEST_FILE, `${declared.label} must name a .json file: ${declared.entry.path}`));
  }

  return requireFile(snapshot, kind, declared.entry.path);
};

/**
 * The configuration the manifest's field writes inline, none when the field holds paths or nothing.
 */
const inlineSource = (json: Schema.JsonObject, kind: ConfigKind): readonly ConfigSource[] => {
  return pipe(
    fieldOf(json, kind.field),
    Option.flatMap(objectOf),
    Option.map((inline): ConfigSource => {
      return {
        file: MANIFEST_FILE,
        json: inline,
        origin: 'inline',
      };
    }),
    Option.toArray,
  );
};

/**
 * Reads the configuration of one kind: the default file, the files the manifest's field names and the object it writes
 * inline, each file once.
 */
export const configSources = (snapshot: PluginSnapshot, json: Schema.JsonObject, kind: ConfigKind): ConfigSources => {
  const declared = declaredPaths(snapshot, json, kind.field);

  const read = [
    requireFile(snapshot, kind, kind.file),
    ...Array.map(declared.paths, (path) => {
      return requireDeclared(snapshot, kind, path);
    }),
  ];

  const files = pipe(
    Array.getSuccesses(read),
    Array.flatMap(Option.toArray),
    Array.dedupeWith((left, right) => {
      return left.file === right.file;
    }),
  );

  return {
    diagnostics: [...declared.diagnostics, ...Array.getFailures(read)],
    sources: [...files, ...inlineSource(json, kind)],
  };
};
