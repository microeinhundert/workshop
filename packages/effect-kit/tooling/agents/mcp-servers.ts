import { Array, Effect, Filter, Function, Option, pipe, Record, Schema, String } from 'effect';

/**
 * An MCP server as both agent configurations declare it, reduced to what decides how it starts: the address of a remote
 * server, or the command and arguments of a local one. Fields only one agent reads (Claude Code's `type` and
 * `alwaysLoad`) are left out when decoding.
 */
export const McpServerSchema = Schema.Union([
  Schema.Struct({
    url: Schema.String,
  }),
  Schema.Struct({
    args: Schema.Array(Schema.String).pipe(Schema.optionalKey),
    command: Schema.String,
  }),
]);

/**
 * The servers of a configuration by name.
 */
export const McpServersSchema = Schema.Record(Schema.String, McpServerSchema);

/**
 * The MCP servers of a configuration by name.
 */
export type McpServers = typeof McpServersSchema.Type;

/**
 * A line of the Codex configuration that this reader does not understand. The reader knows the `[mcp_servers.<name>]`
 * tables with string and string-list values that the file uses; anything else is refused instead of skipped, so the
 * comparison never passes for what it did not read.
 */
export class McpConfigInvalid extends Schema.TaggedError<
  McpConfigInvalid,
  {
    readonly brand: unique symbol;
  }
>()('McpConfigInvalid', {
  message: Schema.String,
}) {}

/**
 * Claude Code's `.mcp.json`: a JSON document whose `mcpServers` member holds the servers by name.
 */
const ClaudeConfigSchema = Schema.Struct({
  mcpServers: McpServersSchema,
});

/**
 * Decodes the text of `.mcp.json`.
 */
const decodeClaude = Schema.decodeEffect(Schema.fromJsonString(ClaudeConfigSchema));

/**
 * The servers `.mcp.json` declares.
 */
export const claudeServers = (text: string) => {
  return Effect.map(decodeClaude(text), ({ mcpServers }) => {
    return mcpServers;
  });
};

/**
 * The header of a table of one server, `[mcp_servers.<name>]`.
 */
const SERVER_TABLE = /^\[mcp_servers\.([\w-]+)\]$/u;

/**
 * A value assignment, `key = value`.
 */
const ASSIGNMENT = /^([\w-]+) = (.+)$/u;

/**
 * Decodes a TOML basic string or an array of them, which are also JSON text.
 */
const decodeValue = Schema.decodeEffect(Schema.fromJsonString(Schema.Union([Schema.String, Schema.Array(Schema.String)])));

/**
 * Decodes the servers read from the Codex configuration; it refuses the keys of a server that the schema does not read.
 */
const decodeServers = Schema.decodeUnknownEffect(McpServersSchema, {
  onExcessProperty: 'error',
});

/**
 * The values read so far: the server whose table is open and the fields of every server by name.
 */
interface Fields {
  readonly open: Option.Option<string>;
  readonly servers: {
    readonly [key: string]: {
      readonly [key: string]: readonly string[] | string;
    };
  };
}

/**
 * Nothing read yet.
 */
const noFields = (): Fields => {
  return {
    open: Option.none(),
    servers: {},
  };
};

/**
 * The name of the server a table header opens, when the line is one.
 */
const tableName = (line: string): Option.Option<string> => {
  return pipe(line, String.match(SERVER_TABLE), Option.flatMap(Array.get(1)));
};

/**
 * The key and the value text of an assignment, when the line is one.
 */
const assignmentOf = (line: string): Option.Option<readonly [string, string]> => {
  return pipe(
    line,
    String.match(ASSIGNMENT),
    Option.flatMap((match) => {
      return Option.all([Array.get(match, 1), Array.get(match, 2)]);
    }),
  );
};

/**
 * The servers with one more field set on one of them.
 */
const withField = (servers: Fields['servers'], server: string, [key, value]: readonly [string, readonly string[] | string]): Fields['servers'] => {
  const current = Option.getOrElse(Record.get(servers, server), Function.constant({}));

  return Record.set(servers, server, Record.set(current, key, value));
};

/**
 * Adds the assignment of a line to the open server.
 */
const assign = (fields: Fields, server: string, [key, text]: readonly [string, string]) => {
  return Effect.map(decodeValue(text), (value): Fields => {
    return {
      open: fields.open,
      servers: withField(fields.servers, server, [key, value]),
    };
  });
};

/**
 * Reads one line of the configuration, which is neither blank nor a comment, into the fields read before it.
 */
const readLine = (fields: Fields, line: string): Effect.Effect<Fields, McpConfigInvalid | Schema.SchemaError> => {
  const name = tableName(line);
  const assignment = assignmentOf(line);

  if (Option.isSome(name)) {
    return Effect.succeed<Fields>({
      open: name,
      servers: Record.set(fields.servers, name.value, {}),
    });
  }

  if (Option.isSome(fields.open) && Option.isSome(assignment)) {
    return assign(fields, fields.open.value, assignment.value);
  }

  return Effect.fail(
    McpConfigInvalid.make({
      message: `Unsupported line of the Codex configuration: ${line}`,
    }),
  );
};

/**
 * Whether a line carries a value or a table: blank lines and comments carry none.
 */
const isContent = (line: string): boolean => {
  return String.isNonEmpty(line) && !pipe(line, String.startsWith('#'));
};

/**
 * The servers `.codex/config.toml` declares, by name, from its `[mcp_servers.<name>]` tables.
 */
export const codexServers = Effect.fn('codexServers')(function* (text: string) {
  const lines = Array.filterMap(String.split(text, /\r?\n/u), (line) => {
    return pipe(line, String.trim, Filter.fromPredicate(isContent));
  });

  const { servers } = yield* Effect.reduce(lines, noFields, readLine);

  return yield* decodeServers(servers);
});
