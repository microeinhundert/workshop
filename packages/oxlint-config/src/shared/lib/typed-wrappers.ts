import { Function, HashSet, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Expressions that only wrap another expression in parentheses, type assertions, non-null assertions or `satisfies`.
 */
type TypedWrapper = ESTree.ParenthesizedExpression | ESTree.TSAsExpression | ESTree.TSNonNullExpression | ESTree.TSSatisfiesExpression | ESTree.TSTypeAssertion;

/**
 * Syntax-only wrappers around an expression: parentheses, `as` and `<T>` assertions, non-null assertions, `satisfies`
 * clauses and optional chains.
 */
type SyntaxWrapper = ESTree.ChainExpression | TypedWrapper;

/**
 * Node types of the wrappers that `unwrapTypedExpression` looks through.
 */
const TYPED_WRAPPERS = HashSet.make('ParenthesizedExpression', 'TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion');

/**
 * Node types of the syntax-only wrappers `unwrapSyntax` looks through: the typed wrappers and the optional chain.
 */
const SYNTAX_WRAPPERS = HashSet.add(TYPED_WRAPPERS, 'ChainExpression');

/**
 * Node types of the wrappers that check a value without claiming a new type for it: parentheses, non-null assertions
 * and `satisfies` clauses.
 */
const CHECKED_WRAPPERS = HashSet.make('ParenthesizedExpression', 'TSNonNullExpression', 'TSSatisfiesExpression');

/**
 * Node types of the parentheses `unwrapParentheses` looks through.
 */
const PARENTHESES = HashSet.make('ParenthesizedExpression');

/**
 * Whether a node only wraps another expression syntactically, in parentheses, an optional chain, a type assertion, a
 * non-null assertion or a `satisfies` clause.
 */
export const isSyntaxWrapper = (node: ESTree.Node): node is SyntaxWrapper => {
  return HashSet.has(SYNTAX_WRAPPERS, node.type);
};

/**
 * The function that peels off the wrappers of the given node types and returns the first node of any other type.
 */
const unwrapWhile = (wrappers: HashSet.HashSet<string>) => {
  /**
   * The node inside the wrappers.
   */
  const unwrap = <Node extends ESTree.Node>(node: Node): ESTree.Expression | Node => {
    if (!isSyntaxWrapper(node) || !HashSet.has(wrappers, node.type)) {
      return node;
    }

    return unwrap(node.expression);
  };

  return unwrap;
};

/**
 * The node inside all syntax-only wrappers, optional chains included (`value!._tag`, `(items as Item[])?.length`).
 */
export const unwrapSyntax = unwrapWhile(SYNTAX_WRAPPERS);

/**
 * Expression inside any parentheses, type assertions, non-null assertions and `satisfies` clauses.
 */
export const unwrapTypedExpression = unwrapWhile(TYPED_WRAPPERS);

/**
 * Expression inside any parentheses, non-null assertions and `satisfies` clauses, which check a value without claiming
 * a new type for it the way an `as` or `<T>` assertion does.
 */
export const unwrapCheckedExpression = unwrapWhile(CHECKED_WRAPPERS);

/**
 * Expression inside any number of wrapping parentheses.
 */
export const unwrapParentheses = unwrapWhile(PARENTHESES);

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
