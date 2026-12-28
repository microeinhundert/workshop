import { Option, Predicate, Record, Schema, SchemaTransformation, Struct, Tuple } from 'effect';

/**
 * The session a hook call belongs to, as Claude Code names it.
 */
export const SessionIdSchema = Schema.String.annotate({
  description: 'The id of the Claude Code session the hook call belongs to, as Claude Code sends it in `session_id`.',
  examples: ['0b6d0c3e-7f3a-4f4e-9d5c-2a8e1c5b7d90'],
}).pipe(Schema.brand('SessionId'));

/**
 * The subagent a hook call comes from, as Claude Code names it.
 */
export const AgentIdSchema = Schema.String.annotate({
  description: 'The id of the subagent the hook call comes from, as Claude Code sends it in `agent_id`.',
  examples: ['agent-7c1e4b2a'],
}).pipe(Schema.brand('AgentId'));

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
  agentId: Schema.OptionFromOptionalKey(AgentIdSchema).pipe(
    Schema.annotateEncoded({
      description: 'The id of the subagent the call comes from; Claude Code sends it only for a subagent or a main thread started with `--agent`.',
    }),
  ),
  agentType: Schema.OptionFromOptionalKey(
    Schema.String.annotate({
      examples: ['Explore'],
    }),
  ).pipe(
    Schema.annotateEncoded({
      description: "The type of the agent the call comes from, such as a subagent's name; Claude Code sends it only for a subagent or a main thread started with `--agent`.",
    }),
  ),
  cwd: Schema.String.annotate({
    description: 'The working directory of the session when Claude Code makes the call.',
    examples: ['/home/ada/shop'],
  }),
  sessionId: SessionIdSchema,
  transcriptPath: Schema.String.annotate({
    description: 'The path of the file where Claude Code keeps the conversation of the session.',
    examples: ['/home/ada/.claude/projects/shop/0b6d0c3e-7f3a-4f4e-9d5c-2a8e1c5b7d90.jsonl'],
  }),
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
 * Reads a value that may be there as the text it is, none where it is anything else: a field no Policy decides by,
 * such as the id of a tool call, never fails the payload it comes in.
 */
const TEXT_OR_NONE = SchemaTransformation.transform({
  decode: (value: Option.Option<Schema.Json>): Option.Option<string> => {
    return Option.filter(value, Predicate.isString);
  },
  encode: (text: Option.Option<string>): Option.Option<Schema.Json> => {
    return text;
  },
});

/**
 * The fields of a tool call, sent before it runs and after it, whether it succeeded or failed.
 */
const TOOL_CALL_FIELDS = {
  ...CALL_FIELDS,
  toolInput: ToolInputSchema.pipe(
    Schema.annotateEncoded({
      description: 'The input of the tool call as Claude Code sends it: the fields the kit reads by name (`command`, `file_path`, `notebook_path`) beside every other field of the tool.',
    }),
  ),
  toolName: Schema.String.annotate({
    description: "The name of the tool Claude Code calls, such as `Bash`, `Edit` or an MCP tool's name.",
    examples: ['Bash'],
  }),
  toolUseId: Schema.OptionFromOptionalKey(
    Schema.Json.annotate({
      examples: ['toolu_01ABC123'],
    }),
  ).pipe(
    Schema.decodeTo(Schema.Option(Schema.String), TEXT_OR_NONE),
    Schema.annotateEncoded({
      description: 'The id of the tool call, a text, the same in its `PreToolUse` and in the `PostToolUse` or `PostToolUseFailure` that follows; absent from a Claude Code that sends none, and read as absent where it is not a text.',
    }),
  ),
};

/**
 * Claude Code's names of {@link TOOL_CALL_FIELDS}.
 */
const TOOL_CALL_KEYS = {
  ...CALL_KEYS,
  toolInput: 'tool_input',
  toolName: 'tool_name',
  toolUseId: 'tool_use_id',
};

/**
 * The fields of a tool call sent with `PreToolUse` and `PostToolUse`; `toolResponse`, what the tool answered, only with
 * `PostToolUse`.
 */
const TOOL_FIELDS = {
  ...TOOL_CALL_FIELDS,
  toolResponse: Schema.OptionFromOptionalKey(Schema.Json).pipe(
    Schema.annotateEncoded({
      description: 'What the tool answered, as JSON; Claude Code sends it only with `PostToolUse`.',
    }),
  ),
};

/**
 * Claude Code's names of {@link TOOL_FIELDS}.
 */
const TOOL_KEYS = {
  ...TOOL_CALL_KEYS,
  toolResponse: 'tool_response',
};

/**
 * The fields of a tool call that failed, sent with `PostToolUseFailure`.
 */
const TOOL_FAILURE_FIELDS = {
  ...TOOL_CALL_FIELDS,
  error: Schema.String.annotate({
    description: 'What went wrong, as a text whose form depends on the tool; for a `Bash` command that ran and exited, the line `Exit code <n>` and then what the command printed.',
    examples: ["Exit code 1\nError: Cannot find module 'express'"],
  }),
  isInterrupt: Schema.OptionFromOptionalKey(Schema.Boolean).pipe(
    Schema.annotateEncoded({
      description: 'Whether the call failed because it was aborted rather than by an error of the tool; absent when Claude Code does not say.',
    }),
  ),
};

/**
 * Claude Code's names of {@link TOOL_FAILURE_FIELDS}.
 */
const TOOL_FAILURE_KEYS = {
  ...TOOL_CALL_KEYS,
  isInterrupt: 'is_interrupt',
};

/**
 * The fields of a stop, sent with `Stop` and `SubagentStop`.
 */
const STOP_FIELDS = {
  ...CALL_FIELDS,
  lastAssistantMessage: Schema.OptionFromOptionalKey(
    Schema.String.annotate({
      examples: ['The checkout total now rounds to cents.'],
    }),
  ).pipe(
    Schema.annotateEncoded({
      description: 'The last message the agent wrote before it tried to stop; absent when Claude Code sends none.',
    }),
  ),
  stopHookActive: Schema.Boolean.annotate({
    description: 'Whether the agent already continues because an earlier `Stop` hook kept it working.',
  }),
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
  Schema.TaggedStruct('PostToolUseFailure', TOOL_FAILURE_FIELDS).pipe(
    Schema.encodeKeys({
      ...TOOL_FAILURE_KEYS,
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
    prompt: Schema.String.annotate({
      description: 'The prompt the user submitted.',
      examples: ['Fix the checkout total.'],
    }),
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
 * The hook events of a tool call, whose calls name a tool and its input: Claude Code matches a hook entry of one by its
 * tool.
 */
export const TOOL_EVENTS = Tuple.make('PostToolUse', 'PostToolUseFailure', 'PreToolUse');

/**
 * A tool call, before it runs or after it succeeded or failed: a hook call of one of {@link TOOL_EVENTS}.
 */
export type ToolUse = Extract<
  HookInput,
  {
    readonly _tag: (typeof TOOL_EVENTS)[number];
  }
>;

/**
 * Whether a hook call is a {@link ToolUse}.
 */
export const isToolUse = HookInputSchema.isAnyOf(TOOL_EVENTS);

/**
 * The part of every Claude Code hook payload read first: the event it was sent for.
 */
const HookEnvelopeSchema = Schema.Struct({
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
