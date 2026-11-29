import { HashSet, Match } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Expressions that only wrap another expression in parentheses, type assertions, non-null assertions or `satisfies`.
 */
type TypedWrapper = ESTree.ParenthesizedExpression | ESTree.TSAsExpression | ESTree.TSNonNullExpression | ESTree.TSSatisfiesExpression | ESTree.TSTypeAssertion;

/**
 * Node types of the wrappers that `unwrapTypedExpression` looks through.
 */
const TYPED_WRAPPERS = HashSet.make('ParenthesizedExpression', 'TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion');

/**
 * Whether an expression only wraps another one.
 */
const isTypedWrapper = (expression: ESTree.Expression): expression is TypedWrapper => {
  return HashSet.has(TYPED_WRAPPERS, expression.type);
};

/**
 * Expression inside any parentheses, type assertions, non-null assertions and `satisfies` clauses.
 */
export const unwrapTypedExpression = (expression: ESTree.Expression): ESTree.Expression => {
  if (!isTypedWrapper(expression)) {
    return expression;
  }

  return unwrapTypedExpression(expression.expression);
};

/**
 * Expression inside any parentheses, non-null assertions and `satisfies` clauses, which check a value without claiming
 * a new type for it the way an `as` or `<T>` assertion does.
 */
export const unwrapCheckedExpression = (expression: ESTree.Expression): ESTree.Expression => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('ParenthesizedExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', (wrapper) => {
      return unwrapCheckedExpression(wrapper.expression);
    }),
    Match.orElse((unwrapped) => {
      return unwrapped;
    }),
  );
};
