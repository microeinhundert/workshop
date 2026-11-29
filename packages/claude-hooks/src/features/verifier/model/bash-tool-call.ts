import { Schema } from 'effect';

/**
 * The part of a PreToolUse hook's input that a Bash guard reads: the shell command the agent is about to run. Claude
 * Code sends further fields (the session, the event name, the call's description), which decoding ignores.
 */
export const BashToolCallSchema = Schema.Struct({
  tool_input: Schema.Struct({
    command: Schema.String,
  }),
  tool_name: Schema.Literal('Bash'),
});

/**
 * Decodes a PreToolUse hook's standard input, a JSON document, into the Bash call it describes.
 */
export const decodeBashToolCall = Schema.decodeEffect(Schema.fromJsonString(BashToolCallSchema));
