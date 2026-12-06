import { Effect, References } from 'effect';

import { debugEnabled } from '#src/shared/lib/debug-switch.ts';

/**
 * Runs a step of the package's build with its debug lines written to its output where `HARNESS_KIT_DEBUG` is true, the
 * switch of the hooks' debug log (`debugEnabled`), such as `build_lock_socket_unsupported` on a system that binds no
 * abstract socket name; without it the build writes from `Info` up, as Effect's default level is.
 */
export const withBuildDebug = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.flatMap(debugEnabled, (enabled) => {
    if (!enabled) {
      return effect;
    }

    return Effect.provideService(effect, References.MinimumLogLevel, 'Debug');
  });
};
