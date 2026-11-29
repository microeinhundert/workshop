import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '#src/shared/lib/node-types.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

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

/**
 * A rule that reports the generator function expressions and the arrow functions with an expression body that
 * `isNodeOfType` finds, on the nodes the linter gives it.
 */
const reportsNarrowedNodes = defineRule({
  create: (context) => {
    return {
      '*': (node) => {
        if (isGeneratorExpression(node) || hasExpressionBody(node)) {
          context.report({
            messageId: 'found',
            node,
          });
        }
      },
    };
  },
  meta: {
    messages: {
      found: 'Found.',
    },
    type: 'suggestion',
  },
});

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'found',
};

ruleTester.run('node-types isNodeOfType', reportsNarrowedNodes, {
  invalid: [
    {
      code: 'const run = function* () { return 1; };',
      errors: [ERROR],
    },
    {
      code: 'const run = () => 1;',
      errors: [ERROR],
    },
  ],
  valid: ['const run = function () { return 1; };', 'const run = () => { return 1; };', 'const run = async function () { return 1; };', 'function* run() { return 1; }', 'run();'],
});
