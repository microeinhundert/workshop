import { noArrayDestructuring } from '../no-array-destructuring.ts';
import { noArrayFilterMap } from '../no-array-filter-map.ts';
import { noArrayIndexRead } from '../no-array-index-read.ts';
import { noArrayLengthComparison } from '../no-array-length-comparison.ts';
import { noConditionalEmptyObjectSpread } from '../no-conditional-empty-object-spread.ts';
import { noInstanceof } from '../no-instanceof.ts';
import { noInvisibleSpaces } from '../no-invisible-spaces.ts';
import { noLineBreakEscapeInUnindent } from '../no-line-break-escape-in-unindent.ts';
import { noLongBooleanExpression } from '../no-long-boolean-expression.ts';
import { noLoops } from '../no-loops.ts';
import { noMutation } from '../no-mutation.ts';
import { noReflectApply } from '../no-reflect-apply.ts';
import { noReflectGet } from '../no-reflect-get.ts';
import { noReturnTernary } from '../no-return-ternary.ts';
import { noThinWrapper } from '../no-thin-wrapper.ts';
import { noThrow } from '../no-throw.ts';
import { noVariadicCallback } from '../no-variadic-callback.ts';
import { preferFunctionConstant } from '../prefer-function-constant.ts';
import { preferNonEmptyElement } from '../prefer-non-empty-element.ts';
import { preferNullishPredicate } from '../prefer-nullish-predicate.ts';
import { preferPredicateCallback } from '../prefer-predicate-callback.ts';
import { preferPredicateCombinators } from '../prefer-predicate-combinators.ts';
import { preferPredicateGuard } from '../prefer-predicate-guard.ts';
import { preferPredicateType } from '../prefer-predicate-type.ts';
import { preferStringConcat } from '../prefer-string-concat.ts';
import { preferStringEmptiness } from '../prefer-string-emptiness.ts';
import { preferStructAssign } from '../prefer-struct-assign.ts';
import { preferTopLevelAwait } from '../prefer-top-level-await.ts';
import { requireBlockComments } from '../require-block-comments.ts';
import { requireMultilineObjects } from '../require-multiline-objects.ts';
import { requireReadableSpacing } from '../require-readable-spacing.ts';
import { requireUnindent } from '../require-unindent.ts';

/**
 * Rules on the readability and syntax of plain code.
 */
export const styleRules = {
  'no-array-destructuring': noArrayDestructuring,
  'no-array-filter-map': noArrayFilterMap,
  'no-array-index-read': noArrayIndexRead,
  'no-array-length-comparison': noArrayLengthComparison,
  'no-conditional-empty-object-spread': noConditionalEmptyObjectSpread,
  'no-instanceof': noInstanceof,
  'no-invisible-spaces': noInvisibleSpaces,
  'no-line-break-escape-in-unindent': noLineBreakEscapeInUnindent,
  'no-long-boolean-expression': noLongBooleanExpression,
  'no-loops': noLoops,
  'no-mutation': noMutation,
  'no-reflect-apply': noReflectApply,
  'no-reflect-get': noReflectGet,
  'no-return-ternary': noReturnTernary,
  'no-thin-wrapper': noThinWrapper,
  'no-throw': noThrow,
  'no-variadic-callback': noVariadicCallback,
  'prefer-function-constant': preferFunctionConstant,
  'prefer-non-empty-element': preferNonEmptyElement,
  'prefer-nullish-predicate': preferNullishPredicate,
  'prefer-predicate-callback': preferPredicateCallback,
  'prefer-predicate-combinators': preferPredicateCombinators,
  'prefer-predicate-guard': preferPredicateGuard,
  'prefer-predicate-type': preferPredicateType,
  'prefer-string-concat': preferStringConcat,
  'prefer-string-emptiness': preferStringEmptiness,
  'prefer-struct-assign': preferStructAssign,
  'prefer-top-level-await': preferTopLevelAwait,
  'require-block-comments': requireBlockComments,
  'require-multiline-objects': requireMultilineObjects,
  'require-readable-spacing': requireReadableSpacing,
  'require-unindent': requireUnindent,
};
