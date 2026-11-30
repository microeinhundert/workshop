import { Effect, Stdio } from 'effect';
import { Command } from 'effect/cli';

import { harnessKitCommand } from '#src/app/cli/harness-kit-command.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import { hookStdio } from '#src/shared/lib/hook-stdio.ts';

/**
 * The command line, run on the given arguments.
 */
const harnessKit = Command.runWith(harnessKitCommand, {
  version: '0.0.0',
});

/**
 * Runs the command line on the given arguments with the given text on its standard input and the given Policies.
 */
export const runHarnessKitWith = Effect.fn('runHarnessKitWith')(function* (policies: readonly Policy[], args: readonly string[], input: Effect.Effect<string>) {
  const text = yield* input;

  return yield* harnessKit(args).pipe(
    Effect.provideService(Stdio.Stdio, hookStdio(text)),
    Effect.provideService(
      HookPolicies,
      HookPolicies.of({
        policies,
      }),
    ),
  );
});

/**
 * Runs the command line on the given arguments with the given text on its standard input and no Policies.
 */
export const runHarnessKit = (args: readonly string[], input: Effect.Effect<string>) => {
  return runHarnessKitWith([], args, input);
};
