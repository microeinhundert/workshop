import { Effect, Exit, Fiber, FiberHandle, Function, SubscriptionRef } from 'effect';

import type { VoiceState } from '#src/features/announcement/model/voice-state.ts';

/**
 * How the voice is once the announcement was made or was not. What makes it says which, and has said in the log why
 * there is none.
 */
const voiceAfter = Effect.fnUntraced(function* (making: Fiber.Fiber<boolean>) {
  const exit = yield* Fiber.await(making);

  const isThere = Exit.match(exit, {
    onFailure: Function.constFalse,
    onSuccess: Function.identity,
  });

  const state: VoiceState = isThere ? 'ready' : 'silent';

  return state;
});

/**
 * Tells how the voice is, for the scope: of one announcement at a time, the last. Where the Stage cannot be served any,
 * the voice stays silent.
 */
export const voiceTeller = Effect.fnUntraced(function* (isServed: boolean) {
  const handle = yield* FiberHandle.make<void>();
  const run = yield* FiberHandle.runtime(handle)();
  const voice = yield* SubscriptionRef.make<VoiceState>(isServed ? 'ready' : 'silent');

  /**
   * Tells of an announcement as it is made, and then what became of it.
   */
  const follow = Effect.fnUntraced(function* (making: Fiber.Fiber<boolean>) {
    yield* SubscriptionRef.set(voice, 'preparing');

    const state = yield* voiceAfter(making);

    yield* SubscriptionRef.set(voice, state);
  });

  return {
    changes: SubscriptionRef.changes(voice),
    tell: (making: Fiber.Fiber<boolean>): void => {
      if (isServed) {
        // Unlike `FiberHandle.run`, this does not break off who asks as the Launcher quits.
        run(follow(making));
      }
    },
  };
});
