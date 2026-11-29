import { assert, describe, it } from '@effect/vitest';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '#src/shared/lib/node-types.ts';

/**
 * Whether a node is a generator function expression. It compiles only when `isNodeOfType` narrows to a node that has
 * the fields of a function expression, which a type that resolves to `never` does not.
 */
const isGeneratorExpression = (node: ESTree.Node): boolean => {
  return isNodeOfType('FunctionExpression')(node) && node.generator;
};

/**
 * Whether a node is an arrow function with an expression body; the type of an arrow function is not a union.
 */
const hasExpressionBody = (node: ESTree.Node): boolean => {
  return isNodeOfType('ArrowFunctionExpression')(node) && node.expression;
};

describe('node-types', () => {
  it('narrows to the node of a type, also where the type of the node is a union', () => {
    assert.isFunction(isGeneratorExpression);
    assert.isFunction(hasExpressionBody);
  });
});
