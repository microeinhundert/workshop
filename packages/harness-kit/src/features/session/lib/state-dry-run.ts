import { Effect, Function } from 'effect';

import { SessionState } from '#src/features/session/api/session-state.ts';

/**
 * Runs an effect on a session state that reads what the sessions keep but writes and removes nothing, so what it runs,
 * a Policy explained by `harness-kit explain` say, leaves the state as it found it.
 */
export const withoutStateWrites = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.provideServiceEffect(
    effect,
    SessionState,
    SessionState.useSync((sessionState) => {
      return SessionState.of({
        ...sessionState,
        remove: Function.constant(Effect.void),
        write: Function.constant(Effect.void),
      });
    }),
  );
};
