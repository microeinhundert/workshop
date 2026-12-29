import { Option, Record, Schema, SchemaTransformation, Struct, Tuple } from 'effect';

/**
 * A tool call's input as Claude Code writes it: the fields the kit reads by name, beside every other field of the tool,
 * such as an MCP tool's own (Atlassian's `issueIdOrKey`), kept as JSON.
 */
const WrittenToolInputSchema = Schema.StructWithRest(
  Schema.Struct({
    command: Schema.String.annotate({
      description: 'The command line a `Bash` tool call runs; absent for other tools.',
      examples: ['npm run test'],
    }).pipe(Schema.optionalKey),
    file_path: Schema.String.annotate({
      description: 'The file a tool call reads or writes, such as `Read`, `Edit` or `Write`; absent for other tools.',
      examples: ['src/cart/total.ts'],
    }).pipe(Schema.optionalKey),
    notebook_path: Schema.String.annotate({
      description: 'The notebook a notebook tool call edits; absent for other tools.',
      examples: ['notebooks/analysis.ipynb'],
    }).pipe(Schema.optionalKey),
  }),
  [Schema.JsonObject],
);

/**
 * A tool call's input as Claude Code writes it.
 */
type WrittenToolInput = typeof WrittenToolInputSchema.Type;

/**
 * A tool call's input as a Policy reads it: the fields the kit reads by name, as `Option`s, and `raw`, the whole input
 * as Claude Code sent it, where a Policy reads the fields of an MCP tool by the names the tool gives them.
 */
const ReadToolInputSchema = Schema.Struct({
  command: Schema.Option(Schema.String),
  filePath: Schema.Option(Schema.String),
  notebookPath: Schema.Option(Schema.String),
  raw: Schema.JsonObject,
});

/**
 * A tool call's input as a Policy reads it.
 */
type ReadToolInput = typeof ReadToolInputSchema.Type;

/**
 * Claude Code's names of the fields of a tool call's input the kit reads by name.
 */
const NAMED_FIELDS = Tuple.make('command', 'file_path', 'notebook_path');

/**
 * A tool call's input: read from Claude Code's, and written back as the raw input with the fields read by name in place
 * of its own: a field read by name that is none is left out, whatever the raw input holds.
 */
export const ToolInputSchema = WrittenToolInputSchema.pipe(
  Schema.decodeTo(
    ReadToolInputSchema,
    SchemaTransformation.transform({
      decode: (written: WrittenToolInput): ReadToolInput => {
        return {
          command: Option.fromUndefinedOr(written.command),
          filePath: Option.fromUndefinedOr(written.file_path),
          notebookPath: Option.fromUndefinedOr(written.notebook_path),
          raw: written,
        };
      },
      encode: (read: ReadToolInput): WrittenToolInput => {
        return Struct.assign(
          Struct.omit(read.raw, NAMED_FIELDS),
          Record.getSomes({
            command: read.command,
            file_path: read.filePath,
            notebook_path: read.notebookPath,
          }),
        );
      },
    }),
  ),
);
