import { Array, Effect } from 'effect';

/**
 * The first item of a list as an effect that fails when the list is empty, so a case reads it with `yield*`.
 */
export const firstOf = <Item>(items: readonly Item[]) => {
  return Effect.fromOption(Array.head(items));
};
