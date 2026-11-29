import { Effect, Function } from 'effect';

import { decodeBashToolCall } from '#src/features/verifier/model/bash-tool-call.ts';
import { requireAdmittedVerifierCommand } from '#src/features/verifier/model/verifier-commands.ts';
import { hookInput } from '#src/shared/lib/hook-input.ts';
import { HookInputInvalid } from '#src/shared/model/hook-failures.ts';

/**
 * Why the guard could not read its input.
 */
const UNREADABLE_INPUT = HookInputInvalid.make({
  message: 'The verifier guard could not read the PreToolUse input of a Bash call.',
});

/**
 * Decides the verifier's next shell command from the PreToolUse input on standard input: succeeds for one of its
 * checks and fails otherwise, with a failure whose message the command line prints for the agent.
 */
export const guardVerifierCommand = Effect.gen(function* () {
  const call = yield* Effect.flatMap(hookInput, decodeBashToolCall).pipe(Effect.mapError(Function.constant(UNREADABLE_INPUT)));

  yield* Effect.fromResult(requireAdmittedVerifierCommand(call.tool_input.command));
});
