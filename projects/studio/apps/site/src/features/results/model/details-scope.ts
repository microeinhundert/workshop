import { Function, Option } from 'effect';

/**
 * The element id a section of image details takes inside a scope, so the same sections can stand twice on one page,
 * as a group's shared composition does beside the details of one of its images: `<scope>-<element>`, or the element's own id
 * outside any scope.
 */
export const scopedId = (scope: string | undefined, element: string) => {
  return Option.match(Option.fromUndefinedOr(scope), {
    onNone: Function.constant(element),
    onSome: (name) => {
      return `${name}-${element}`;
    },
  });
};
