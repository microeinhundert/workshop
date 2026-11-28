import { pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * The syntax-tree node of a type.
 */
type NodeOfType<Type extends ESTree.Node['type']> = Extract<
  ESTree.Node,
  {
    readonly type: Type;
  }
>;

/**
 * The refinement that holds for a syntax-tree node of the given type and narrows it to that node.
 */
export const isNodeOfType = <const Type extends ESTree.Node['type']>(type: Type): Predicate.Refinement<ESTree.Node, NodeOfType<Type>> => {
  return (node): node is NodeOfType<Type> => {
    return node.type === type;
  };
};

/**
 * Whether a node is a function that runs code: an arrow function, a function declaration or a function expression.
 */
export const isRuntimeFunction = pipe(isNodeOfType('ArrowFunctionExpression'), Predicate.or(isNodeOfType('FunctionDeclaration')), Predicate.or(isNodeOfType('FunctionExpression')));
