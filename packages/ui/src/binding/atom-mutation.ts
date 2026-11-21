import { Effect, type Scope } from 'effect';
import { Atom, type AtomRegistry } from 'effect/reactivity';

/**
 * Runs a mutation atom with its input and succeeds with its result. The mutation stays mounted until it settles,
 * and its reactivity keys invalidate the queries that depend on it.
 */
export const mutate = Effect.fnUntraced(function* <Input, Success, Failure>(
  mutation: Atom.AtomResultFn<Input, Success, Failure>,
  input: Input,
): Effect.fn.Return<Success, Failure, AtomRegistry.AtomRegistry | Scope.Scope> {
  yield* Atom.mount(mutation);
  yield* Atom.set(mutation, input);

  return yield* Atom.getResult(mutation, {
    suspendOnWaiting: true,
  });
}, Effect.scoped);
