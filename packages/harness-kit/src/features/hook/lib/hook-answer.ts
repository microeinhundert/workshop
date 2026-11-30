import { Effect, Function } from 'effect';

import { decodeHookPayload, type HookEvent } from '#src/features/hook/model/hook-payload.ts';
import { hookInput } from '#src/shared/lib/hook-input.ts';
import { HookInputInvalid } from '#src/shared/model/hook-failures.ts';

/**
 * The failure with the given message: the hook's payload is unusable.
 */
const invalidInput = (message: string) => {
  return HookInputInvalid.make({
    message: `The hook could not read its Claude Code payload: ${message}`,
  });
};

/**
 * The payload on standard input; each way it can fail has its own message.
 */
const hookPayload = Effect.flatMap(hookInput, decodeHookPayload).pipe(
  Effect.catchTags({
    PlatformError: (cause) => {
      return Effect.fail(invalidInput(`its standard input could not be read (${cause.message})`));
    },
    SchemaError: Function.constant(Effect.fail(invalidInput('its input is not JSON with a known hook_event_name'))),
  }),
);

/**
 * Answers Claude Code's call of the hook configured for the given event. It reads the payload and objects to nothing,
 * which Claude Code reads as consent; it fails with `HookInputInvalid` when the payload cannot be read or was sent for
 * another event, which blocks.
 */
export const answerHook = Effect.fn('answerHook')(function* (event: HookEvent) {
  yield* Effect.filterOrFail(
    hookPayload,
    (payload) => {
      return payload.hook_event_name === event;
    },
    (payload) => {
      return invalidInput(`it was sent for ${payload.hook_event_name}, but the hook is configured for ${event}`);
    },
  );
});
