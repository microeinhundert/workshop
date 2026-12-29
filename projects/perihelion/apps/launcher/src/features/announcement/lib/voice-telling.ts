import { LookupTable } from '@microeinhundert/effect-kit';
import { Effect, Exit, Fiber, FiberHandle, Function, Option, SubscriptionRef } from 'effect';

import type { MadeAnnouncement } from '#src/features/announcement/model/announcement.ts';
import type { VoiceState } from '#src/features/announcement/model/voice-state.ts';

/**
 * Why a name that was given is not said, as far as it is known before anything is spoken.
 */
type Unsaid = Option.Option<'tooLong' | 'unsayable'>;

/**
 * Tells of an announcement of a Show that has begun: what makes it, and why its name is not said where that is known.
 */
export type TellVoice = (making: Fiber.Fiber<MadeAnnouncement>, unsaid: Unsaid) => void;

/**
 * How the voice is by what became of the announcement, and by why its name is not said where that was known before.
 */
const VOICE_AFTER = LookupTable.make<MadeAnnouncement, (unsaid: Unsaid) => VoiceState>({
  absent: Function.constant('silent'),
  asWorded: Option.getOrElse(Function.constant<VoiceState>('ready')),
  withoutName: Function.constant('tooLong'),
});

/**
 * How the voice is once the announcement was made or was not. What makes it says which, and has said in the log why
 * there is none. An announcement that is there says the name unless that was known not to be said, or its welcome came
 * out too long.
 */
const voiceAfter = Effect.fnUntraced(function* (making: Fiber.Fiber<MadeAnnouncement>, unsaid: Unsaid) {
  const exit = yield* Fiber.await(making);

  const made = Exit.match(exit, {
    onFailure: Function.constant<MadeAnnouncement>('absent'),
    onSuccess: Function.identity,
  });

  return VOICE_AFTER.get(made)(unsaid);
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
  const follow = Effect.fnUntraced(function* (making: Fiber.Fiber<MadeAnnouncement>, unsaid: Unsaid) {
    yield* SubscriptionRef.set(voice, 'preparing');

    const state = yield* voiceAfter(making, unsaid);

    yield* SubscriptionRef.set(voice, state);
  });

  /**
   * Tells of an announcement, unless the Stage is served none.
   */
  const tell: TellVoice = (making, unsaid) => {
    if (isServed) {
      // Unlike `FiberHandle.run`, this does not break off who asks as the Launcher quits.
      run(follow(making, unsaid));
    }
  };

  return {
    changes: SubscriptionRef.changes(voice),
    tell,
  };
});
