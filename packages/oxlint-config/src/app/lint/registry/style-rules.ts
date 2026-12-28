import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
import { maxCommentWidth } from '../max-comment-width.ts';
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
import { noReturnTernary } from '../no-return-ternary.ts';
import { noThinWrapper } from '../no-thin-wrapper.ts';
import { noThrow } from '../no-throw.ts';
import { noVariadicCallback } from '../no-variadic-callback.ts';
import { predicateName } from '../predicate-name.ts';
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
import { requireSuppressionReason } from '../require-suppression-reason.ts';
import { requireUnindent } from '../require-unindent.ts';

/**
 * Rules on the readability and syntax of plain code.
 */
export const styleRules: RuleTable = {
  'max-comment-width': {
    level: 'error',
    rule: maxCommentWidth,
  },
  'no-array-destructuring': {
    level: 'error',
    rule: noArrayDestructuring,
  },
  'no-array-filter-map': {
    level: 'error',
    rule: noArrayFilterMap,
  },
  'no-array-index-read': {
    level: 'error',
    rule: noArrayIndexRead,
  },
  'no-array-length-comparison': {
    level: 'error',
    rule: noArrayLengthComparison,
  },
  'no-conditional-empty-object-spread': {
    level: 'error',
    rule: noConditionalEmptyObjectSpread,
  },
  'no-instanceof': {
    level: 'error',
    rule: noInstanceof,
  },
  'no-invisible-spaces': {
    level: 'error',
    rule: noInvisibleSpaces,
  },
  'no-line-break-escape-in-unindent': {
    level: 'error',
    rule: noLineBreakEscapeInUnindent,
  },
  'no-long-boolean-expression': {
    level: 'error',
    rule: noLongBooleanExpression,
  },
  'no-loops': {
    level: 'error',
    rule: noLoops,
  },
  'no-mutation': {
    level: 'error',
    rule: noMutation,
  },
  'no-return-ternary': {
    level: 'error',
    rule: noReturnTernary,
  },
  'no-thin-wrapper': {
    level: 'error',
    rule: noThinWrapper,
  },
  'no-throw': {
    level: 'off',
    note: 'Enabled for source below; a test or a tool may throw where a foreign API asks for it.',
    rule: noThrow,
  },
  'no-variadic-callback': {
    level: 'error',
    rule: noVariadicCallback,
  },
  'predicate-name': {
    level: 'error',
    rule: predicateName,
  },
  'prefer-function-constant': {
    level: 'error',
    rule: preferFunctionConstant,
  },
  'prefer-non-empty-element': {
    level: 'error',
    rule: preferNonEmptyElement,
  },
  'prefer-nullish-predicate': {
    level: 'error',
    rule: preferNullishPredicate,
  },
  'prefer-predicate-callback': {
    level: 'error',
    rule: preferPredicateCallback,
  },
  'prefer-predicate-combinators': {
    level: 'error',
    rule: preferPredicateCombinators,
  },
  'prefer-predicate-guard': {
    level: 'error',
    rule: preferPredicateGuard,
  },
  'prefer-predicate-type': {
    level: 'error',
    rule: preferPredicateType,
  },
  'prefer-string-concat': {
    level: 'error',
    rule: preferStringConcat,
  },
  'prefer-string-emptiness': {
    level: 'error',
    rule: preferStringEmptiness,
  },
  'prefer-struct-assign': {
    level: 'error',
    rule: preferStructAssign,
  },
  'prefer-top-level-await': {
    level: 'error',
    rule: preferTopLevelAwait,
  },
  'require-block-comments': {
    level: 'error',
    rule: requireBlockComments,
  },
  'require-multiline-objects': {
    level: 'error',
    rule: requireMultilineObjects,
  },
  'require-readable-spacing': {
    level: 'error',
    rule: requireReadableSpacing,
  },
  'require-suppression-reason': {
    level: 'error',
    rule: requireSuppressionReason,
  },
  'require-unindent': {
    level: 'error',
    rule: requireUnindent,
  },
};
