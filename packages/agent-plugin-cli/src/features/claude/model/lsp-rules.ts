import { Array, Option, pipe, Result, type Schema } from 'effect';

import { entriesOf, objectOf, stringOf, typeName } from '#src/features/claude/model/claude-json.ts';
import { type ConfigSource, configSources } from '#src/features/claude/model/config-sources.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, warning } from '#src/shared/model/diagnostic.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * What the LSP rules give: the problems found and the servers Claude Code can start.
 */
export interface LspServersCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly servers: readonly string[];
}

/**
 * The problem of a server without the command that starts it.
 */
const commandDiagnostics = (file: string, name: string, server: Schema.JsonObject): readonly Diagnostic[] => {
  return pipe(
    fieldOf(server, 'command'),
    Option.flatMap(stringOf),
    Option.match({
      onNone: () => {
        return [warning('lsp_server_command_missing', file, `${name}.command must be a string: Claude Code cannot start the server without it`)];
      },
      onSome: Array.empty<Diagnostic>,
    }),
  );
};

/**
 * The problem of a server without the file extensions it serves.
 */
const extensionDiagnostics = (file: string, name: string, server: Schema.JsonObject): readonly Diagnostic[] => {
  return pipe(
    fieldOf(server, 'extensionToLanguage'),
    Option.flatMap(objectOf),
    Option.match({
      onNone: () => {
        return [warning('lsp_server_extensions_missing', file, `${name}.extensionToLanguage must map file extensions to languages: without it the server serves no file`)];
      },
      onSome: Array.empty<Diagnostic>,
    }),
  );
};

/**
 * The problems of one language server: it needs the command that starts it and the file extensions it serves.
 */
const serverDiagnostics = (file: string, name: string, value: Schema.Json): readonly Diagnostic[] => {
  const server = objectOf(value);

  if (Option.isNone(server)) {
    return [warning('lsp_server_wrong_type', file, `${name} must be an object; received ${typeName(value)}, so Claude Code cannot start it`)];
  }

  return [...commandDiagnostics(file, name, server.value), ...extensionDiagnostics(file, name, server.value)];
};

/**
 * Checks each server of the sources, by name.
 */
const serverChecks = (sources: readonly ConfigSource[]) => {
  return Array.flatMap(sources, (source) => {
    return Array.map(entriesOf(source.json), ([name, value]) => {
      return {
        diagnostics: serverDiagnostics(source.file, name, value),
        name,
      };
    });
  });
};

/**
 * Checks every language server of a plugin: `.lsp.json`, the files the manifest's `lspServers` names and the servers it
 * writes inline. A server Claude Code cannot start is a warning, since the rest of the plugin still loads.
 */
export const checkLspServers = (snapshot: PluginSnapshot, json: Schema.JsonObject): LspServersCheck => {
  const read = configSources(snapshot, json, {
    code: 'lsp',
    field: 'lspServers',
    file: '.lsp.json',
  });

  const checks = serverChecks(read.sources);

  return {
    diagnostics: [
      ...read.diagnostics,
      ...Array.flatMap(checks, (check) => {
        return check.diagnostics;
      }),
    ],
    servers: pipe(
      checks,
      Array.filterMap((check) => {
        if (!Array.isReadonlyArrayEmpty(check.diagnostics)) {
          return Result.failVoid;
        }

        return Result.succeed(check.name);
      }),
      Array.dedupe,
    ),
  };
};
