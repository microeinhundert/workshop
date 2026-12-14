import { Boolean, Effect, Function, Option } from 'effect';

import { SessionState } from '#src/features/session/api/session-state.ts';

/**
 * Runs an effect on a session state that reads what the sessions keep but writes, removes and claims nothing, so what
 * it runs, a Policy explained by `harness-kit explain` say, leaves the state as it found it, and sweeps nothing. A
 * claim answers as the real one would for the state as it stands: true while the entry is not there, every time.
 */
export const withoutStateWrites = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.provideServiceEffect(
    effect,
    SessionState,
    SessionState.useSync((sessionState) => {
      return SessionState.of({
        ...sessionState,
        claim: (gitDir, name) => {
          return Effect.map(sessionState.isClaimed(gitDir, name), Boolean.not);
        },
        once: (call, name) => {
          return Effect.map(sessionState.read(call, name), Option.isNone);
        },
        remove: Function.constant(Effect.void),
        sweep: Function.constant(Effect.succeed(0)),
        write: Function.constant(Effect.void),
      });
    }),
  );
};
