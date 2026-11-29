import { Function, HashSet, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Expressions that only wrap another expression in parentheses, type assertions, non-null assertions or `satisfies`.
 */
type TypedWrapper = ESTree.ParenthesizedExpression | ESTree.TSAsExpression | ESTree.TSNonNullExpression | ESTree.TSSatisfiesExpression | ESTree.TSTypeAssertion;

/**
 * Syntax-only wrappers around an expression: parentheses, optional chains and type-level annotations.
 */
type SyntaxWrapper = ESTree.ChainExpression | TypedWrapper;

/**
 * Node types of the syntax-only wrappers `unwrapSyntax` looks through: the typed wrappers and the optional chain.
 */
const SYNTAX_WRAPPERS = HashSet.make('ChainExpression', 'ParenthesizedExpression', 'TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion');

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
 * Whether a node only wraps another expression syntactically, in parentheses, an optional chain, a type assertion, a
 * non-null assertion or a `satisfies` clause.
 */
export const isSyntaxWrapper = (node: ESTree.Node): node is SyntaxWrapper => {
  return HashSet.has(SYNTAX_WRAPPERS, node.type);
};

/**
 * The node inside all syntax-only wrappers, optional chains included (`value!._tag`, `(items as Item[])?.length`).
 */
export const unwrapSyntax = <Node extends ESTree.Node>(node: Node): ESTree.Expression | Node => {
  if (!isSyntaxWrapper(node)) {
    return node;
  }

  return unwrapSyntax(node.expression);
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

/**
 * The outermost of the parentheses, type assertions, non-null assertions and `satisfies` clauses that wrap a node, or
 * the node itself when none does: the expression its surroundings read.
 */
export const outermostTypedWrapper = (node: ESTree.Node): ESTree.Node => {
  const wrapper = Option.filter(Option.fromNullishOr(node.parent), (parent) => {
    return HashSet.has(TYPED_WRAPPERS, parent.type);
  });

  return Option.match(wrapper, {
    onNone: Function.constant(node),
    onSome: outermostTypedWrapper,
  });
};
