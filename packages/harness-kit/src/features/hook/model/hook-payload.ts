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
 * The part of every Claude Code hook payload the command line reads before it answers: the event it was sent for. Claude
 * Code's snake_case field names are kept.
 */
export const HookPayloadSchema = Schema.Struct({
  hook_event_name: HookEventSchema,
});

/**
 * Reads a hook payload from the JSON text on the hook's standard input.
 */
export const decodeHookPayload = Schema.decodeEffect(Schema.fromJsonString(HookPayloadSchema));
