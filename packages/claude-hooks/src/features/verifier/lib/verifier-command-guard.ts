import { Effect, Function, Stdio, Stream } from 'effect';

import { decodeBashToolCall } from '#src/features/verifier/model/bash-tool-call.ts';
import { admitVerifierCommand } from '#src/features/verifier/model/verifier-commands.ts';
import { HookInputInvalid } from '#src/shared/model/hook-failures.ts';

/**
 * Why the guard could not read its input.
 */
const UNREADABLE_INPUT = HookInputInvalid.make({
  message: 'The verifier guard could not read the PreToolUse input of a Bash call.',
});

/**
 * The hook's standard input as one text.
 */
const hookInput = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;

  return yield* stdio.stdin.pipe(Stream.decodeText, Stream.mkString);
});

/**
 * Decides the verifier's next shell command from the PreToolUse input on standard input: succeeds for one of its
 * checks and fails otherwise, with a failure whose message the command line prints for the agent.
 */
export const guardVerifierCommand = Effect.gen(function* () {
  const call = yield* Effect.flatMap(hookInput, decodeBashToolCall).pipe(Effect.mapError(Function.constant(UNREADABLE_INPUT)));

  yield* Effect.fromResult(admitVerifierCommand(call.tool_input.command));
});
