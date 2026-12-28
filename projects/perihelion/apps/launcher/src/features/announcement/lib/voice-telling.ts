import type { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Effect, Fiber, FiberHandle, type FileSystem, Function, type Path, SubscriptionRef } from 'effect';

import { isKept } from '#src/features/announcement/api/kept-announcements.ts';
import type { VoiceState } from '#src/features/announcement/model/voice-state.ts';
import type { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * How the voice is once the announcement was made or was not.
 */
const voiceAfter = Effect.fnUntraced(function* (making: Fiber.Fiber<void>, id: AnnouncementId) {
  yield* Fiber.await(making);

  const isThere = yield* Effect.orElseSucceed(isKept(id), Function.constFalse);
  const state: VoiceState = isThere ? 'ready' : 'silent';

  return state;
});

/**
 * Tells how the voice is, for the scope: of one announcement at a time, the last. Where the Stage cannot be served any,
 * the voice stays silent.
 */
export const voiceTeller = Effect.fnUntraced(function* (isServed: boolean) {
  const handle = yield* FiberHandle.make<void>();
  const run = yield* FiberHandle.runtime(handle)<FileSystem.FileSystem | LauncherFolder | Path.Path>();
  const voice = yield* SubscriptionRef.make<VoiceState>(isServed ? 'ready' : 'silent');

  /**
   * Tells of an announcement as it is made, and then what became of it.
   */
  const follow = Effect.fnUntraced(function* (making: Fiber.Fiber<void>, id: AnnouncementId) {
    yield* SubscriptionRef.set(voice, 'preparing');

    const state = yield* voiceAfter(making, id);

    yield* SubscriptionRef.set(voice, state);
  });

  return {
    changes: SubscriptionRef.changes(voice),
    tell: (making: Fiber.Fiber<void>, id: AnnouncementId): void => {
      if (isServed) {
        // Unlike `FiberHandle.run`, this does not break off who asks as the Launcher quits.
        run(follow(making, id));
      }
    },
  };
});
