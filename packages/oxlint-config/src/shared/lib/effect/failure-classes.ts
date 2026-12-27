import { Option, type Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, type References } from '../references.ts';

/**
 * The suffix of the name of a module that declares failure classes.
 */
export const FAILURES_SUFFIX = '-failures';

/**
 * The constructors of a failure class: Effect's `Schema` and `Data` error classes, tagged or not.
 */
const FAILURE_CONSTRUCTORS: readonly string[] = ['Data.Error', 'Data.TaggedError', 'Schema.Error', 'Schema.TaggedError'];

/**
 * Whether a base class is a failure constructor, or a call of one at any depth
 * (`Schema.TaggedError<Self>()('Tag', {})`, `Data.TaggedError('Tag')<{}>`).
 */
const isFailureBase = (references: References, node: ESTree.Node): boolean => {
  if (isReferenceTo(references, node, FAILURE_CONSTRUCTORS)) {
    return true;
  }

  return node.type === 'CallExpression' && isFailureBase(references, node.callee);
};

/**
 * Whether a class extends a failure constructor.
 */
export const isFailureClass = (references: References): Predicate.Predicate<ESTree.Class> => {
  return ({ superClass }) => {
    return Option.exists(Option.fromNullishOr(superClass), (base) => {
      return isFailureBase(references, base);
    });
  };
};
