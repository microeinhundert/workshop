import { Array, Predicate, Record } from 'effect';

/**
 * One entry of {@link classNames}: a class an element always has, one a component may not have received, or classes
 * keyed to whether the element has them.
 */
export type ClassName =
  | string
  | undefined
  | {
      readonly [key: string]: boolean | undefined;
    };

/**
 * The classes one {@link ClassName} adds to an element.
 */
const namesOf = (name: ClassName): readonly string[] => {
  if (Predicate.isUndefined(name)) {
    return [];
  }

  if (Predicate.isString(name)) {
    return [name];
  }

  return Record.keys(
    Record.filter(name, (enabled) => {
      return enabled === true;
    }),
  );
};

/**
 * Joins the class names of an element, leaving out the ones a component did not receive and the conditional ones
 * that are switched off.
 *
 * @example
 * classNames(styles.heading, { [styles.compact]: props.compact }, props.class);
 */
export const classNames = (...names: readonly ClassName[]) => {
  return Array.join(Array.flatMap(names, namesOf), ' ');
};
