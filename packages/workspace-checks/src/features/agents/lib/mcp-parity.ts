import { Array, Effect, FileSystem, Option, Path, pipe, Record, Schema, String } from 'effect';

import { claudeServers, codexServers, type McpServers, McpServerSchema } from '#src/features/agents/lib/mcp-servers.ts';
import type { Finding } from '#src/features/check/model/check.ts';
import { checkConstructor } from '#src/features/config/model/check-constructor.ts';

/**
 * The options of `mcp-parity`: the two configurations it compares, relative to the repository root.
 */
const McpParityOptionsSchema = Schema.Struct({
  claude: Schema.NonEmptyString.annotate({
    description: "The path of Claude Code's MCP configuration, a JSON file with `mcpServers`, relative to the repository root.",
    examples: ['.mcp.json'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('.mcp.json'))),
  codex: Schema.NonEmptyString.annotate({
    description: "The path of Codex's configuration, a TOML file with `[mcp_servers.<name>]` tables, relative to the repository root.",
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
 * The finding for a server both configurations declare, about how they differ: one lacks it, or they start it
 * differently; none when they agree.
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
export const mcpDifferences = (claude: Declared, codex: Declared): readonly Finding[] => {
  return pipe(
    Array.union(Record.keys(claude.servers), Record.keys(codex.servers)),
    Array.sort(String.Order),
    Array.flatMap((name) => {
      return serverFindings(name, claude, codex);
    }),
  );
};

/**
 * The text of a file of the repository at the root.
 */
const fileText = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, file));
});

/**
 * The `mcp-parity` constructor: its Check reports every MCP server that Claude Code's and Codex's configurations
 * declare differently, so that both agents see the same servers. A configuration it cannot read fails the run instead
 * of passing.
 */
export const MCP_PARITY_CONSTRUCTOR = checkConstructor({
  make: (options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const claudeText = yield* fileText(context.root, options.claude);
        const codexText = yield* fileText(context.root, options.codex);
        const claude = yield* claudeServers(claudeText);
        const codex = yield* codexServers(codexText);

        return mcpDifferences(
          {
            path: options.claude,
            servers: claude,
          },
          {
            path: options.codex,
            servers: codex,
          },
        );
      }),
    };
  },
  name: 'mcp-parity',
  options: McpParityOptionsSchema,
});
