import { Schema } from 'effect';

/**
 * The Claude Code hook events the kit answers.
 */
export const HookEventSchema = Schema.Literals(['PostToolUse', 'PreToolUse', 'SessionStart', 'Stop', 'SubagentStop', 'UserPromptSubmit']);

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
 * The session a hook call belongs to, as Claude Code names it.
 */
export const SessionIdSchema = Schema.String.pipe(Schema.brand('SessionId'));

/**
 * The subagent a hook call comes from, as Claude Code names it.
 */
export const AgentIdSchema = Schema.String.pipe(Schema.brand('AgentId'));

/**
 * The fields of a tool call's input that Policies read; the others are ignored. `issueIdOrKey` is the issue an
 * Atlassian MCP tool names (`editJiraIssue`, `transitionJiraIssue`), which the tracker-fields check reads.
 */
const ToolInputSchema = Schema.Struct({
  command: Schema.OptionFromOptionalKey(Schema.String),
  filePath: Schema.OptionFromOptionalKey(Schema.String),
  issueIdOrKey: Schema.OptionFromOptionalKey(Schema.String),
  notebookPath: Schema.OptionFromOptionalKey(Schema.String),
}).pipe(
  Schema.encodeKeys({
    filePath: 'file_path',
    notebookPath: 'notebook_path',
  }),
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
 * Claude Code's names of {@link CALL_FIELDS}, and of the event, which tags the input.
 */
const CALL_KEYS = {
  agentId: 'agent_id',
  agentType: 'agent_type',
  event: 'hook_event_name',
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
 * One hook call as a Policy reads it, told apart by its `event`: Claude Code's payload with camelCase names and
 * optional fields as `Option`s; branch on it with `HookInputSchema.match` or `HookInputSchema.guards`. Decoding ignores
 * the fields it does not name; a field a Policy needs is added here, with its Claude Code name in the keys.
 */
export const HookInputSchema = Schema.Union([
  Schema.Struct({
    ...CALL_FIELDS,
    event: Schema.Literal('SessionStart'),
  }).pipe(Schema.encodeKeys(CALL_KEYS)),
  Schema.Struct({
    ...CALL_FIELDS,
    event: Schema.Literal('UserPromptSubmit'),
    prompt: Schema.String,
  }).pipe(Schema.encodeKeys(CALL_KEYS)),
  Schema.Struct({
    ...TOOL_FIELDS,
    event: Schema.Literal('PreToolUse'),
  }).pipe(Schema.encodeKeys(TOOL_KEYS)),
  Schema.Struct({
    ...TOOL_FIELDS,
    event: Schema.Literal('PostToolUse'),
  }).pipe(Schema.encodeKeys(TOOL_KEYS)),
  Schema.Struct({
    ...STOP_FIELDS,
    event: Schema.Literal('Stop'),
  }).pipe(Schema.encodeKeys(STOP_KEYS)),
  Schema.Struct({
    ...STOP_FIELDS,
    event: Schema.Literal('SubagentStop'),
  }).pipe(Schema.encodeKeys(STOP_KEYS)),
]).pipe(Schema.toTaggedUnion('event'));

/**
 * One hook call as a Policy reads it.
 */
export type HookInput = typeof HookInputSchema.Type;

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
