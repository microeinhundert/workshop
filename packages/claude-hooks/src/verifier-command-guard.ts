import { Console, Effect, Stdio, Stream } from 'effect';

import { decodeBashToolCall } from '#src/bash-tool-call.ts';
import { HookInputInvalid } from '#src/hook-failures.ts';
import { admitVerifierCommand } from '#src/verifier-commands.ts';

/**
 * Why the guard could not read its input.
 */
const UNREADABLE_INPUT = HookInputInvalid.make({ message: 'The verifier guard could not read the PreToolUse input of a Bash call.' });

/**
 * The hook's standard input as one text.
 */
const hookInput = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;

  return yield* Stream.mkString(Stream.decodeText(stdio.stdin));
});

/**
 * Decides the verifier's next shell command from the PreToolUse input on standard input: succeeds for one of its
 * checks and fails otherwise, after printing the reason to standard error, where Claude Code shows it to the agent.
 */
export const guardVerifierCommand = Effect.gen(function* () {
  const call = yield* Effect.flatMap(hookInput, decodeBashToolCall).pipe(
    Effect.mapError(() => {
      return UNREADABLE_INPUT;
    }),
  );

  yield* Effect.fromResult(admitVerifierCommand(call.tool_input.command));
}).pipe(
  Effect.tapError((failure) => {
    return Console.error(failure.message);
  }),
);
