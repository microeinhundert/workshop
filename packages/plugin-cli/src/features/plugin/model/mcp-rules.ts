import { Array, Function, Match, Option, pipe, Predicate, Record, Result, type Schema, String } from 'effect';

import type { Target } from '#src/features/plugin/model/check-options.ts';
import { requireManifest } from '#src/features/plugin/model/manifest-file.ts';
import { emptyObject, objectField } from '#src/features/plugin/model/manifest-identity.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { isJsonObject } from '#src/shared/model/encoded-text.ts';
import { fieldOf, httpsUrl } from '#src/shared/model/text-field.ts';

/**
 * The MCP servers a manifest declares, by name, whether any is reached by URL, and the problems found in it.
 */
export interface McpCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly remote: boolean;
  readonly servers: readonly string[];
}

/**
 * The schema a portable MCP manifest names.
 */
const MCP_SCHEMA = 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json';

/**
 * The codes of an MCP manifest that cannot be read.
 */
const MCP_CODES = {
  malformed: 'mcp_manifest_json_malformed',
  notFile: 'plugin_mcp_path_not_file',
  notObject: 'mcp_manifest_wrong_type',
  unreadable: 'mcp_manifest_unreadable',
};

/**
 * Checks URLs for HTTPS without credentials.
 */
const isHttps = httpsUrl({
  credentials: 'credentials',
  scheme: 'scheme',
});

/**
 * Why an object's field is no HTTPS URL, if it is not.
 */
const httpsProblem = (object: Schema.JsonObject, key: string): Option.Option<string> => {
  const value = fieldOf(object, key);

  if (Option.isNone(value) || !Predicate.isString(value.value)) {
    return Option.some(`${key} is required`);
  }

  return pipe(
    isHttps(value.value),
    Option.map((violation) => {
      return `${key} ${violation.message}`;
    }),
  );
};

/**
 * Where a server is declared and what it is checked for.
 */
interface ServerScope {
  readonly file: string;
  readonly target: Target;
}

/**
 * Why a client of mode `provided` is incomplete.
 */
const clientIdProblems = (client: Schema.JsonObject): readonly string[] => {
  if (Option.exists(fieldOf(client, 'clientId'), Predicate.isString)) {
    return [];
  }

  return ['client.clientId is required for client.mode provided'];
};

/**
 * Why an OAuth client is incomplete, by its mode: `dcr` needs a registration URL, `provided` a client id and `cimd`
 * nothing more.
 */
const clientProblems = (auth: Schema.JsonObject): readonly string[] => {
  const client = objectField(auth, 'client');

  if (Option.isSome(fieldOf(client, 'clientSecret'))) {
    return ['client.clientSecret must not be in the plugin; enter the secret in the dashboard'];
  }

  return Match.value(Option.getOrUndefined(fieldOf(client, 'mode'))).pipe(
    Match.when('dcr', () => {
      return Option.toArray(httpsProblem(auth, 'registrationUrl'));
    }),
    Match.when('provided', () => {
      return clientIdProblems(client);
    }),
    Match.when('cimd', Function.constant([])),
    Match.orElse(() => {
      return ['client.mode must be dcr, provided or cimd'];
    }),
  );
};

/**
 * Why a server's authentication settings are incomplete: no type, an unsupported type, or OAuth without its endpoints
 * and client.
 */
const authProblems = (auth: Schema.Json): readonly string[] => {
  if (!isJsonObject(auth)) {
    return ['auth must be an object'];
  }

  return Match.value(Option.getOrUndefined(fieldOf(auth, 'type'))).pipe(
    Match.when('none', Function.constant([])),
    Match.whenOr('oauth', 'mixed', () => {
      return [...Option.toArray(httpsProblem(auth, 'authorizationUrl')), ...Option.toArray(httpsProblem(auth, 'tokenUrl')), ...clientProblems(auth)];
    }),
    Match.orElse(() => {
      return ['auth.type must be none, oauth or mixed; API keys are not supported'];
    }),
  );
};

/**
 * Why a server without authentication settings is incomplete: a submission must state them, even as none.
 */
const missingAuthProblems = (target: Target): readonly string[] => {
  if (target !== 'submission') {
    return [];
  }

  return ['extensions["com.openai"].auth is required; set its type to none for a server without authentication'];
};

/**
 * The authentication problems of a remote server: required at submission, checked wherever they are given.
 */
const authDiagnostics = (scope: ServerScope, name: string, server: Schema.JsonObject): readonly Diagnostic[] => {
  const problems = pipe(
    fieldOf(objectField(objectField(server, 'extensions'), 'com.openai'), 'auth'),
    Option.match({
      onNone: () => {
        return missingAuthProblems(scope.target);
      },
      onSome: authProblems,
    }),
  );

  return Array.map(problems, (problem) => {
    return failure('mcp_auth_incomplete', scope.file, `MCP server ${name}: ${problem}`);
  });
};

/**
 * The problems of how a server is reached: a local command, or an HTTPS URL with its authentication.
 */
const transportDiagnostics = (scope: ServerScope, name: string, server: Schema.JsonObject): readonly Diagnostic[] => {
  const url = fieldOf(server, 'url');

  if (Option.isNone(url) && Option.exists(fieldOf(server, 'command'), Predicate.isString)) {
    return [];
  }

  if (Option.isNone(url)) {
    return [failure('mcp_server_transport_missing', scope.file, `MCP server ${name} needs a url or a command`)];
  }

  if (!Predicate.isString(url.value) || Option.isSome(isHttps(url.value))) {
    return [failure('mcp_server_url_format', scope.file, `MCP server ${name} must be reached at an HTTPS URL without credentials`)];
  }

  return authDiagnostics(scope, name, server);
};

/**
 * The problems of one server: its name, its shape, how it is reached and how it authenticates.
 */
const serverDiagnostics = (scope: ServerScope, name: string, server: Schema.Json): readonly Diagnostic[] => {
  if (String.isEmpty(String.trim(name))) {
    return [failure('mcp_server_name_empty', scope.file, 'Every MCP server name must hold a character other than whitespace')];
  }

  if (!isJsonObject(server)) {
    return [failure('mcp_server_wrong_type', scope.file, `MCP server ${name} must be an object`)];
  }

  return transportDiagnostics(scope, name, server);
};

/**
 * Requires the portable MCP manifest's `$schema`, where it names one, to be the MCP schema.
 */
const schemaDiagnostics = (file: string, json: Schema.JsonObject): readonly Diagnostic[] => {
  const schema = fieldOf(json, '$schema');

  if (Option.isNone(schema) || schema.value === MCP_SCHEMA) {
    return [];
  }

  return [failure('mcp_schema_invalid', file, `$schema must be ${MCP_SCHEMA}`)];
};

/**
 * The check of a manifest whose servers could not be read.
 */
const withoutServers = (diagnostic: Diagnostic): McpCheck => {
  return {
    diagnostics: [diagnostic],
    remote: false,
    servers: [],
  };
};

/**
 * Whether one of the servers is a remote one, reached at a URL.
 */
const hasRemoteServer = (servers: Schema.JsonObject): boolean => {
  return Array.some(Record.values<string, Schema.Json>(servers), (server) => {
    return isJsonObject(server) && Record.has<string, Schema.Json>(server, 'url');
  });
};

/**
 * Checks the servers of a manifest that holds an object.
 */
const serversCheck = (file: string, json: Schema.JsonObject, target: Target): McpCheck => {
  const servers = fieldOf(json, 'mcpServers');

  if (Option.isNone(servers)) {
    return withoutServers(failure('mcp_servers_missing', file, `${file} must hold an mcpServers object`));
  }

  if (!isJsonObject(servers.value)) {
    return withoutServers(failure('mcp_servers_wrong_type', file, 'mcpServers must be an object'));
  }

  const entries = Record.toEntries(servers.value);

  return {
    diagnostics: [
      ...schemaDiagnostics(file, json),
      ...Array.flatMap(entries, ([name, server]) => {
        return serverDiagnostics(
          {
            file,
            target,
          },
          name,
          server,
        );
      }),
    ],
    remote: hasRemoteServer(servers.value),
    servers: Record.keys<string, Schema.Json>(servers.value),
  };
};

/**
 * Checks the plugin's MCP manifest: its servers, how each is reached, and the authentication each declares.
 */
export const checkMcpServers = (snapshot: PluginSnapshot, file: string, target: Target): McpCheck => {
  const read = requireManifest(snapshot, file, MCP_CODES);

  if (Result.isFailure(read)) {
    return {
      diagnostics: [read.failure],
      remote: false,
      servers: [],
    };
  }

  return serversCheck(file, Option.getOrElse(read.success, emptyObject), target);
};
