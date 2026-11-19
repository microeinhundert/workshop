import { Array, Predicate } from 'effect';

/**
 * Joins the class names of an element, leaving out the ones a component did not receive.
 */
export const classNames = (...names: readonly (string | undefined)[]) => {
  return Array.join(Array.filter(names, Predicate.isString), ' ');
};
