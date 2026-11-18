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
 * Node types of expressions whose value is syntactically established where they are written.
 */
const KNOWN_VALUE_EXPRESSIONS = HashSet.make('ArrayExpression', 'ArrowFunctionExpression', 'ClassExpression', 'FunctionExpression', 'Literal', 'NewExpression', 'ObjectExpression', 'TemplateLiteral', 'UnaryExpression');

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
 * Whether an expression, once unwrapped, is a literal, object, array, function, class, instantiation or unary expression.
 */
export const isKnownEvidenceExpression = (expression: ESTree.Expression): boolean => {
  return HashSet.has(KNOWN_VALUE_EXPRESSIONS, unwrapTypedExpression(expression).type);
};
