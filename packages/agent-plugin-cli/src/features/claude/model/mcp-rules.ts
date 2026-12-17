import { Array, Option, pipe, Predicate, Result, Schema } from 'effect';
import { Url } from 'effect/http';

import { entriesOf, objectOf, stringOf, typeName } from '#src/features/claude/model/claude-json.ts';
import { type ConfigSource, configSources } from '#src/features/claude/model/config-sources.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure, isFailure, warning } from '#src/shared/model/diagnostic.ts';
import { valueAs } from '#src/shared/model/json-shape.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * The transports of a remote MCP server.
 */
const REMOTE_TYPES = Schema.Literals(['http', 'sse', 'ws']);

/**
 * A JSON value narrowed to a remote transport where it is one.
 */
const remoteTypeOf = valueAs(REMOTE_TYPES);

/**
 * The hosts a server may reach over plain HTTP: the machine itself.
 */
const LOOPBACK_HOSTS: readonly string[] = ['127.0.0.1', '[::1]', 'localhost'];

/**
 * What the MCP rules give: the problems found, the servers Claude Code loads and whether one of them is remote.
 */
export interface McpServersCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly remote: boolean;
  readonly servers: readonly string[];
}

/**
 * One server's problems, and whether it is remote.
 */
interface ServerCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly name: string;
  readonly remote: boolean;
}

/**
 * Where a server is declared: the file and the path of the server in it, for messages.
 */
interface ServerScope {
  readonly at: string;
  readonly file: string;
}

/**
 * The warning of a remote URL that sends requests in cleartext to another machine.
 */
const cleartextDiagnostics = (scope: ServerScope, url: string): readonly Diagnostic[] => {
  const parsed = Result.getSuccess(Url.fromString(url));

  if (Option.isNone(parsed)) {
    return [failure('mcp_server_url_invalid', scope.file, `${scope.at}.url must be an absolute URL: ${url}`)];
  }

  if (parsed.value.protocol !== 'http:' || Array.contains(LOOPBACK_HOSTS, parsed.value.hostname)) {
    return [];
  }

  return [warning('mcp_server_url_insecure', scope.file, `${scope.at}.url uses http:// to a non-loopback host, so requests and credentials travel in cleartext; use https://`)];
};

/**
 * Checks a remote server: it needs a URL.
 */
const checkRemote = (scope: ServerScope, server: Schema.JsonObject): readonly Diagnostic[] => {
  return pipe(
    fieldOf(server, 'url'),
    Option.flatMap(stringOf),
    Option.match({
      onNone: () => {
        return [failure('mcp_server_url_missing', scope.file, `${scope.at}.url must be a string: a remote server needs the URL it is reached at`)];
      },
      onSome: (url) => {
        return cleartextDiagnostics(scope, url);
      },
    }),
  );
};

/**
 * The problem of a local server whose command is no string.
 */
const commandTypeDiagnostics = (scope: ServerScope, command: Schema.Json): readonly Diagnostic[] => {
  if (Predicate.isString(command)) {
    return [];
  }

  return [failure('mcp_server_command_wrong_type', scope.file, `${scope.at}.command must be a string; received ${typeName(command)}`)];
};

/**
 * Checks a local server: it needs a command, and a server with a URL but no type is a remote one missing its type.
 */
const checkLocal = (scope: ServerScope, server: Schema.JsonObject, typed: boolean): readonly Diagnostic[] => {
  if (!typed && Option.isSome(fieldOf(server, 'url'))) {
    return [failure('mcp_server_type_missing', scope.file, `${scope.at}.type is missing: a server with a url must set type to http, sse or ws, or Claude Code reads it as a local server without a command and drops it`)];
  }

  return pipe(
    fieldOf(server, 'command'),
    Option.match({
      onNone: () => {
        return [failure('mcp_server_command_missing', scope.file, `${scope.at}.command must be a string: a local server needs the command that starts it`)];
      },
      onSome: (command) => {
        return commandTypeDiagnostics(scope, command);
      },
    }),
  );
};

/**
 * Checks an object server by its transport.
 */
const checkTransport = (scope: ServerScope, name: string, server: Schema.JsonObject): ServerCheck => {
  const type = fieldOf(server, 'type');

  if (Option.isNone(type) || type.value === 'stdio') {
    return {
      diagnostics: checkLocal(scope, server, Option.isSome(type)),
      name,
      remote: false,
    };
  }

  if (Option.isSome(remoteTypeOf(type.value))) {
    return {
      diagnostics: checkRemote(scope, server),
      name,
      remote: true,
    };
  }

  return {
    diagnostics: [failure('mcp_server_type_unknown', scope.file, `${scope.at}.type must be stdio (or absent) for a local command, or http, sse or ws for a remote server`)],
    name,
    remote: false,
  };
};

/**
 * Checks one server by its transport.
 */
const checkServer = (file: string, name: string, value: Schema.Json): ServerCheck => {
  const scope = {
    at: `mcpServers.${name}`,
    file,
  };

  const server = objectOf(value);

  if (Option.isNone(server)) {
    return {
      diagnostics: [failure('mcp_server_wrong_type', file, `${scope.at} must be an object; received ${typeName(value)}`)],
      name,
      remote: false,
    };
  }

  return checkTransport(scope, name, server.value);
};

/**
 * The servers of a source: a file may wrap them in `mcpServers` or hold them as they are.
 */
const sourceServers = (source: ConfigSource): Schema.JsonObject => {
  return pipe(
    fieldOf(source.json, 'mcpServers'),
    Option.flatMap(objectOf),
    Option.getOrElse(() => {
      return source.json;
    }),
  );
};

/**
 * Checks each server of the sources.
 */
const serverChecks = (sources: readonly ConfigSource[]): readonly ServerCheck[] => {
  return Array.flatMap(sources, (source) => {
    return Array.map(entriesOf(sourceServers(source)), ([name, value]) => {
      return checkServer(source.file, name, value);
    });
  });
};

/**
 * Checks every MCP server of a plugin: `.mcp.json`, the files the manifest's `mcpServers` names and the servers it
 * writes inline. Claude Code drops a server with an error.
 */
export const checkMcpServers = (snapshot: PluginSnapshot, json: Schema.JsonObject): McpServersCheck => {
  const read = configSources(snapshot, json, {
    code: 'mcp',
    field: 'mcpServers',
    file: '.mcp.json',
  });

  const checks = serverChecks(read.sources);

  const loaded = Array.filter(checks, (check) => {
    return !Array.some(check.diagnostics, isFailure);
  });

  return {
    diagnostics: [
      ...read.diagnostics,
      ...Array.flatMap(checks, (check) => {
        return check.diagnostics;
      }),
    ],
    remote: Array.some(loaded, (check) => {
      return check.remote;
    }),
    servers: Array.dedupe(
      Array.map(loaded, (check) => {
        return check.name;
      }),
    ),
  };
};
