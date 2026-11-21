import { Effect, Schema, Sink, Stdio, Stream } from 'effect';

import { BashToolCallSchema } from '#src/bash-tool-call.ts';

/**
 * Writes a Bash call as the JSON document Claude Code sends a PreToolUse hook.
 */
const encodeBashCall = Schema.encodeEffect(Schema.fromJsonString(BashToolCallSchema));

/**
 * The PreToolUse input of a Bash call of the given command, as Claude Code writes it to a hook's standard input.
 */
export const bashCall = (command: string) => {
  return Stream.fromEffect(
    Effect.orDie(
      encodeBashCall({
        tool_input: {
          command,
        },
        tool_name: 'Bash',
      }),
    ),
  );
};

/**
 * The standard I/O of a hook process whose standard input carries the given text and whose output goes nowhere.
 */
export const hookStdio = (input: Stream.Stream<string>) => {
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
