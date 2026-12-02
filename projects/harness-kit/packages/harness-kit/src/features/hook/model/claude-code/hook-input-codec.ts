import { Option, Record, Schema, SchemaTransformation, Struct, Tuple } from 'effect';

/**
 * The session a hook call belongs to, as Claude Code names it.
 */
export const SessionIdSchema = Schema.String.pipe(Schema.brand('SessionId'));

/**
 * The subagent a hook call comes from, as Claude Code names it.
 */
export const AgentIdSchema = Schema.String.pipe(Schema.brand('AgentId'));

/**
 * A tool call's input as Claude Code writes it: the fields the kit reads by name, beside every other field of the tool,
 * such as an MCP tool's own (Atlassian's `issueIdOrKey`), kept as JSON.
 */
const WrittenToolInputSchema = Schema.StructWithRest(
  Schema.Struct({
    command: Schema.optionalKey(Schema.String),
    file_path: Schema.optionalKey(Schema.String),
    notebook_path: Schema.optionalKey(Schema.String),
  }),
  [Schema.Record(Schema.String, Schema.Json)],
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
  raw: Schema.Record(Schema.String, Schema.Json),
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
const ToolInputSchema = WrittenToolInputSchema.pipe(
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

/**
 * The fields Claude Code sends with every event: the session, its working folder and transcript, and the agent (only
 * for a subagent, or a main thread started with `--agent`).
 */
const CALL_FIELDS = {
  agentId: Schema.OptionFromOptionalKey(AgentIdSchema),
  agentType: Schema.OptionFromOptionalKey(Schema.String),
  cwd: Schema.String,
  sessionId: SessionIdSchema,
  transcriptPath: Schema.String,
};

/**
 * Claude Code's names of {@link CALL_FIELDS}; the `_tag`, the event, is written as `hook_event_name` beside them.
 */
const CALL_KEYS = {
  agentId: 'agent_id',
  agentType: 'agent_type',
  sessionId: 'session_id',
  transcriptPath: 'transcript_path',
};

/**
 * The fields of a tool call, sent with `PreToolUse` and `PostToolUse`; `toolResponse`, what the tool answered, only
 * with `PostToolUse`.
 */
const TOOL_FIELDS = {
  ...CALL_FIELDS,
  toolInput: ToolInputSchema,
  toolName: Schema.String,
  toolResponse: Schema.OptionFromOptionalKey(Schema.Json),
};

/**
 * Claude Code's names of {@link TOOL_FIELDS}.
 */
const TOOL_KEYS = {
  ...CALL_KEYS,
  toolInput: 'tool_input',
  toolName: 'tool_name',
  toolResponse: 'tool_response',
};

/**
 * The fields of a stop, sent with `Stop` and `SubagentStop`.
 */
const STOP_FIELDS = {
  ...CALL_FIELDS,
  lastAssistantMessage: Schema.OptionFromOptionalKey(Schema.String),
  stopHookActive: Schema.Boolean,
};

/**
 * Claude Code's names of {@link STOP_FIELDS}.
 */
const STOP_KEYS = {
  ...CALL_KEYS,
  lastAssistantMessage: 'last_assistant_message',
  stopHookActive: 'stop_hook_active',
};

/**
 * One hook call as a Policy reads it, told apart by its `_tag`, the event: Claude Code's payload with camelCase names
 * and optional fields as `Option`s; branch on it with `Match.tag`, `HookInputSchema.match` or `HookInputSchema.guards`.
 * Decoding ignores the fields it does not name, but for a tool call's input, kept whole in `toolInput.raw`; a field a
 * Policy needs is added here, with its Claude Code name in the keys.
 */
export const HookInputSchema = Schema.Union([
  Schema.TaggedStruct('PostToolUse', TOOL_FIELDS).pipe(
    Schema.encodeKeys({
      ...TOOL_KEYS,
      _tag: 'hook_event_name',
    }),
  ),
  Schema.TaggedStruct('PreToolUse', TOOL_FIELDS).pipe(
    Schema.encodeKeys({
      ...TOOL_KEYS,
      _tag: 'hook_event_name',
    }),
  ),
  Schema.TaggedStruct('SessionStart', CALL_FIELDS).pipe(
    Schema.encodeKeys({
      ...CALL_KEYS,
      _tag: 'hook_event_name',
    }),
  ),
  Schema.TaggedStruct('Stop', STOP_FIELDS).pipe(
    Schema.encodeKeys({
      ...STOP_KEYS,
      _tag: 'hook_event_name',
    }),
  ),
  Schema.TaggedStruct('SubagentStop', STOP_FIELDS).pipe(
    Schema.encodeKeys({
      ...STOP_KEYS,
      _tag: 'hook_event_name',
    }),
  ),
  Schema.TaggedStruct('UserPromptSubmit', {
    ...CALL_FIELDS,
    prompt: Schema.String,
  }).pipe(
    Schema.encodeKeys({
      ...CALL_KEYS,
      _tag: 'hook_event_name',
    }),
  ),
]).pipe(Schema.toTaggedUnion('_tag'));

/**
 * One hook call as a Policy reads it.
 */
export type HookInput = typeof HookInputSchema.Type;

/**
 * The Claude Code hook events the kit answers: the tags of {@link HookInputSchema}, in its order, which is name order.
 */
export const HookEventSchema = Schema.Literals(HookInputSchema.discriminants);

/**
 * A Claude Code hook event, such as `PreToolUse`.
 */
export type HookEvent = typeof HookEventSchema.Type;

/**
 * The part of every Claude Code hook payload read first: the event it was sent for.
 */
export const HookEnvelopeSchema = Schema.Struct({
  hook_event_name: HookEventSchema,
});

/**
 * Reads the event a payload was sent for from the JSON text on the hook's standard input.
 */
export const decodeHookEnvelope = Schema.decodeEffect(Schema.fromJsonString(HookEnvelopeSchema));

/**
 * Reads a whole hook call from the JSON text on the hook's standard input.
 */
export const decodeHookInput = Schema.decodeEffect(Schema.fromJsonString(HookInputSchema));

/**
 * Writes a hook call as the JSON text Claude Code sends; for tests and payload builders.
 */
export const encodeHookInput = Schema.encodeEffect(Schema.fromJsonString(HookInputSchema));
