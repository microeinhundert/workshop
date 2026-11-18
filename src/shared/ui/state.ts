import { MutableRef } from 'effect';

/**
 * Replaces a component's state with a fresh value that carries the given field changes.
 * The changes are typed against the state, so only its own fields can be set. Spread is used instead of
 * `Struct.assign`, whose computed result type TypeScript cannot relate back to a generic `State`.
 */
export const mergeState = <State extends object, Keys extends keyof State>(state: MutableRef.MutableRef<State>, changes: Pick<State, Keys>) => {
  return MutableRef.update(state, (current) => {
    return { ...current, ...changes };
  });
};
