import { HashSet } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { unwrapTypedExpression } from './typed-wrappers.ts';

/**
 * Node types of expressions whose value is syntactically established where they are written.
 */
export const KNOWN_VALUE_EXPRESSIONS = HashSet.make('ArrayExpression', 'ArrowFunctionExpression', 'ClassExpression', 'FunctionExpression', 'Literal', 'NewExpression', 'ObjectExpression', 'TemplateLiteral', 'UnaryExpression');

/**
 * Whether an expression, once unwrapped, is a literal, object, array, function, class, instantiation or unary
 * expression.
 */
export const isKnownEvidenceExpression = (expression: ESTree.Expression): boolean => {
  return HashSet.has(KNOWN_VALUE_EXPRESSIONS, unwrapTypedExpression(expression).type);
};
