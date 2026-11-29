import { Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * The syntax-tree node of a type.
 */
type NodeOfType<Type extends ESTree.Node['type']> = ESTree.Node extends infer Candidate
  ? Candidate extends {
      readonly type: infer Tag;
    }
    ? Type extends Tag
      ? Candidate
      : never
    : never
  : never;

/**
 * The refinement that holds for a syntax-tree node of the given type and narrows it to that node.
 */
export const isNodeOfType = <const Type extends ESTree.Node['type']>(type: Type): Predicate.Refinement<ESTree.Node, NodeOfType<Type>> => {
  return (node): node is NodeOfType<Type> => {
    return node.type === type;
  };
};

/**
 * The parent of a node when it is a node of the given type.
 */
export const parentOfType = <const Type extends ESTree.Node['type']>(node: ESTree.Node, type: Type): Option.Option<NodeOfType<Type>> => {
  return pipe(Option.fromNullishOr(node.parent), Option.filter(isNodeOfType(type)));
};

/**
 * Whether a node is a function that runs code: an arrow function, a function declaration or a function expression.
 */
export const isRuntimeFunction = pipe(isNodeOfType('ArrowFunctionExpression'), Predicate.or(isNodeOfType('FunctionDeclaration')), Predicate.or(isNodeOfType('FunctionExpression')));
