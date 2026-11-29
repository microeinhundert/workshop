import { HashSet, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Nodes that start a new function body, so bindings on either side of them belong to different flows.
 */
const FUNCTION_BOUNDARY_TYPES = HashSet.make('ArrowFunctionExpression', 'FunctionDeclaration', 'FunctionExpression', 'TSDeclareFunction', 'TSEmptyBodyFunctionExpression');

/**
 * Nearest enclosing function of a node, or the program when the node sits outside every function.
 */
export const enclosingBoundary = (node: ESTree.Node): ESTree.Node => {
  const { parent } = node;

  if (Predicate.isNull(parent)) {
    return node;
  }

  if (parent.type === 'Program' || HashSet.has(FUNCTION_BOUNDARY_TYPES, parent.type)) {
    return parent;
  }

  return enclosingBoundary(parent);
};
