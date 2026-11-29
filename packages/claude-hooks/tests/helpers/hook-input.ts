import { Effect, type PlatformError, Schema, Sink, Stdio, Stream } from 'effect';

import { SessionStartInputSchema } from '#src/features/checkout/model/session-start-input.ts';
import { BashToolCallSchema } from '#src/features/verifier/model/bash-tool-call.ts';

/**
 * Writes a Bash call as the JSON document Claude Code sends a PreToolUse hook.
 */
const encodeBashCall = Schema.encodeEffect(Schema.fromJsonString(BashToolCallSchema));

/**
 * Writes a SessionStart input as the JSON document Claude Code sends.
 */
const encodeSessionStartInput = Schema.encodeEffect(Schema.fromJsonString(SessionStartInputSchema));

/**
 * The PreToolUse input of a Bash call of the given command, as Claude Code writes it to a hook's standard input.
 */
export const bashCall = (command: string) => {
  return encodeBashCall({
    tool_input: {
      command,
    },
    tool_name: 'Bash',
  }).pipe(Effect.orDie, Stream.fromEffect);
};

/**
 * The standard I/O of a hook process whose standard input carries the given text and whose output goes nowhere.
 */
export const hookStdio = (input: Stream.Stream<string, PlatformError.PlatformError>) => {
  return Stdio.make({
    args: Effect.succeed([]),
    stderr: () => {
      return Sink.drain;
    },
    stdin: Stream.encodeText(input),
    stdout: () => {
      return Sink.drain;
    },
  });
};

/**
 * The SessionStart input of a session working in the given directory, as Claude Code writes it to a hook's standard
 * input.
 */
export const sessionStartInput = (cwd: string) => {
  return encodeSessionStartInput({
    cwd,
  }).pipe(Effect.orDie, Stream.fromEffect);
};
