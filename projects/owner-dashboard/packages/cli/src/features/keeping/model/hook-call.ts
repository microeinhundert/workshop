import { Schema } from 'effect';

/**
 * The version of the protocol that the harness asks and hears an external Policy in.
 */
const PROTOCOL = 1;

/**
 * The ID of a session or of a call, which is also the name of a file.
 */
const FileNameSchema = Schema.String.check(Schema.isPattern(/^[\w-]+$/u));

/**
 * The ID of a session.
 */
const SessionIdSchema = FileNameSchema.pipe(Schema.brand('SessionId'));

/**
 * The ID of a session.
 */
export type SessionId = typeof SessionIdSchema.Type;

/**
 * The ID of a call.
 */
const CallIdSchema = FileNameSchema.pipe(Schema.brand('CallId'));

/**
 * The ID of a call.
 */
export type CallId = typeof CallIdSchema.Type;

/**
 * The end of a turn.
 */
const TurnEndSchema = Schema.Struct({
  hook_event_name: Schema.Literal('Stop'),
  session_id: SessionIdSchema,
});

/**
 * A call of a tool that has succeeded.
 */
const ToolCallSchema = Schema.Struct({
  hook_event_name: Schema.Literal('PostToolUse'),
  session_id: SessionIdSchema,
  tool_input: Schema.JsonObject,
  tool_name: Schema.String,
  tool_use_id: Schema.OptionFromOptionalKey(CallIdSchema),
});

/**
 * A call of a tool that has succeeded.
 */
export type ToolCall = typeof ToolCallSchema.Type;

/**
 * A call of a tool that has succeeded, or the end of a turn.
 */
const HookCallSchema = Schema.Union([ToolCallSchema, TurnEndSchema]);

/**
 * A call of a tool that has succeeded, or the end of a turn.
 */
export type HookCall = typeof HookCallSchema.Type;

/**
 * What the harness asks about: a call of a tool, or the end of a turn.
 */
export const RequestSchema = Schema.fromJsonString(
  Schema.Struct({
    input: HookCallSchema,
    protocol: Schema.Literal(PROTOCOL),
  }),
);

/**
 * The call or the turn goes on.
 */
export const Allow = Schema.TaggedStruct('Allow', {});

/**
 * The turn does not end yet.
 */
export const BlockStop = Schema.TaggedStruct('BlockStop', {
  fix: Schema.String,
  reason: Schema.String,
});

/**
 * The session reads something, and goes on.
 */
export const Context = Schema.TaggedStruct('Context', {
  text: Schema.String,
});

/**
 * What the harness is to do.
 */
const DecisionSchema = Schema.Union([Allow, BlockStop, Context]);

/**
 * Writes the answer that the harness reads.
 */
const encodeAnswer = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      output: Schema.Struct({
        decision: DecisionSchema,
      }),
      protocol: Schema.Literal(PROTOCOL),
    }),
  ),
);

/**
 * The answer that the harness reads.
 */
export const answerText = (decision: typeof DecisionSchema.Type) => {
  return encodeAnswer({
    output: {
      decision,
    },
    protocol: PROTOCOL,
  });
};
