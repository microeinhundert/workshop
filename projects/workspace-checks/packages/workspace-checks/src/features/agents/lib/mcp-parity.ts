// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { Array, Effect, FileSystem, Option, pipe, Record, Schema, String } from 'effect';

import { claudeServers } from '#src/features/agents/lib/claude-mcp-servers.ts';
import { codexServers } from '#src/features/agents/lib/codex-mcp-servers.ts';
import { type McpServers, McpServerSchema } from '#src/features/agents/lib/mcp-server.ts';
import type { Finding } from '#src/features/check/model/check.ts';
import { checkConstructor } from '#src/features/config/model/check-constructor.ts';
import { declaredFile, type OptionsBase } from '#src/shared/lib/declared-file.ts';

/**
 * The options of `mcp-parity`: the two configurations it compares, each relative to the repository root, or to the
 * folder of the configuration file that writes the entry when it starts with `./` or `../`.
 */
const McpParityOptionsSchema = Schema.Struct({
  claude: Schema.NonEmptyString.annotate({
    description: "The path of Claude Code's MCP configuration, a JSON file with `mcpServers`, relative to the repository root, or to the folder of the configuration file that writes the entry when it starts with `./` or `../`.",
    examples: ['.mcp.json'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('.mcp.json'))),
  codex: Schema.NonEmptyString.annotate({
    description: "The path of Codex's configuration, a TOML file with `[mcp_servers.<name>]` tables, relative to the repository root, or to the folder of the configuration file that writes the entry when it starts with `./` or `../`.",
    examples: ['.codex/config.toml'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('.codex/config.toml'))),
});

/**
 * Whether two declarations of a server start it the same way.
 */
const sameServer = Schema.toEquivalence(McpServerSchema);

/**
 * The two configurations a comparison reads, each with its path and the servers it declares.
 */
interface Declared {
  readonly path: string;
  readonly servers: McpServers;
}

/**
 * The finding for a server the first configuration declares and the second does not.
 */
const missingServer = (name: string, declared: Declared, missing: Declared): Finding => {
  return {
    fix: `Declare \`${name}\` in ${missing.path} as ${declared.path} declares it, or remove it from ${declared.path}.`,
    message: `The MCP server \`${name}\` is declared in ${declared.path} but not in ${missing.path}, so the two agents see different servers.`,
    subject: name,
  };
};

/**
 * The finding for a server both configurations declare, about how they
 * differ: one lacks it, or they start it differently; none when they agree.
 */
const serverFindings = (name: string, claude: Declared, codex: Declared): readonly Finding[] => {
  const inClaude = Record.get(claude.servers, name);
  const inCodex = Record.get(codex.servers, name);

  if (Option.isNone(inCodex)) {
    return [missingServer(name, claude, codex)];
  }

  if (Option.isNone(inClaude)) {
    return [missingServer(name, codex, claude)];
  }

  if (sameServer(inClaude.value, inCodex.value)) {
    return [];
  }

  return [
    {
      fix: `Give \`${name}\` the same address, command and arguments in ${claude.path} and ${codex.path}.`,
      message: `The MCP server \`${name}\` starts differently in ${claude.path} and ${codex.path}, so the two agents run different servers.`,
      subject: name,
    },
  ];
};

/**
 * Every server the two configurations disagree on, by name.
 */
const mcpDifferences = (claude: Declared, codex: Declared): readonly Finding[] => {
  return pipe(
    Array.union(Record.keys(claude.servers), Record.keys(codex.servers)),
    Array.sort(String.Order),
    Array.flatMap((name) => {
      return serverFindings(name, claude, codex);
    }),
  );
};

/**
 * The servers a configuration declares, read with the given reader from the file
 * the options name, which a Violation names relative to the repository root.
 */
const declaredServers = Effect.fnUntraced(function* <Failure, Services>(base: OptionsBase, file: string, servers: (text: string) => Effect.Effect<McpServers, Failure, Services>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const declared = yield* declaredFile(base, file);
  const text = yield* fileSystem.readFileString(declared.absolute);

  const found: Declared = {
    path: declared.relative,
    servers: yield* servers(text),
  };

  return found;
});

/**
 * The `mcp-parity` constructor: its Check reports every MCP server that Claude
 * Code's and Codex's configurations declare differently, so that both agents see the
 * same servers. A configuration it cannot read fails the run instead of passing.
 */
export const MCP_PARITY_CONSTRUCTOR = checkConstructor({
  make: (options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const base: OptionsBase = {
          configFolder: entry.configFolder,
          root: context.root,
        };

        const claude = yield* declaredServers(base, options.claude, claudeServers);
        const codex = yield* declaredServers(base, options.codex, codexServers);

        return mcpDifferences(claude, codex);
      }),
    };
  },
  name: 'mcp-parity',
  options: McpParityOptionsSchema,
});
