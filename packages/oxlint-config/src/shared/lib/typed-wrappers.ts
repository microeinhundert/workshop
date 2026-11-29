import { HashSet } from 'effect';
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
