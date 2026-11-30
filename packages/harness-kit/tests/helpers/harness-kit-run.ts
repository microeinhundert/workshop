import { Effect, Schema, Stdio } from 'effect';
import { Command } from 'effect/cli';

import { harnessKitCommand } from '#src/app/cli/harness-kit-command.ts';
import { type HookEvent, HookPayloadSchema } from '#src/features/hook/model/hook-payload.ts';
import { hookStdio } from '#src/shared/lib/hook-stdio.ts';

/**
 * The command line, run on the given arguments.
 */
const harnessKit = Command.runWith(harnessKitCommand, {
  version: '0.0.0',
});

/**
 * Writes a hook payload as the JSON document Claude Code sends a hook.
 */
const encodeHookPayload = Schema.encodeEffect(Schema.fromJsonString(HookPayloadSchema));

/**
 * The payload Claude Code writes to a hook's standard input for the given event.
 */
export const hookPayload = (event: HookEvent) => {
  return encodeHookPayload({
    hook_event_name: event,
  }).pipe(Effect.orDie);
};

/**
 * Runs the command line on the given arguments with the given text on its standard input.
 */
export const runHarnessKit = Effect.fn('runHarnessKit')(function* (args: readonly string[], input: Effect.Effect<string>) {
  const text = yield* input;

  return yield* harnessKit(args).pipe(Effect.provideService(Stdio.Stdio, hookStdio(text)));
});
