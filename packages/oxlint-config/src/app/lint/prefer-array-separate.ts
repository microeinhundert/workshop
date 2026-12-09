import { Array, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The function that splits an iterable by a `Result`-returning filter.
 */
const PARTITION = ['Array.partition'];

/**
 * The identity function of `effect`, qualified or imported on its own.
 */
const IDENTITY = ['Function.identity', 'identity'];

/**
 * Whether a function literal returns its only parameter as it is: `(result) => result`.
 */
const isIdentityLiteral = (node: ESTree.Node): boolean => {
  if (node.type !== 'ArrowFunctionExpression') {
    return false;
  }

  const parameters = node.params;

  if (!Predicate.isTupleOf(parameters, 1)) {
    return false;
  }

  const [parameter] = parameters;
  const returned = node.body;

  if (parameter.type !== 'Identifier' || returned.type !== 'Identifier') {
    return false;
  }

  return returned.name === parameter.name;
};

/**
 * Whether a filter is the identity: `Function.identity`, `identity` or a function literal that returns its parameter.
 */
const isIdentity = (references: References, filter: ESTree.Node): boolean => {
  const unwrapped = unwrapSyntax(filter);

  return isReferenceTo(references, unwrapped, IDENTITY) || isIdentityLiteral(unwrapped);
};

/**
 * Requires `Array.separate(results)` to split an iterable of `Result`s, not `Array.partition` with the identity as its
 * filter (`Array.partition(results, Function.identity)`, or `Array.partition(Function.identity)` in a pipe), which
 * Effect documents as the same.
 */
export const preferArraySeparate = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, PARTITION)) {
          return;
        }

        const splitsResults = Option.exists(Array.last(node.arguments), (filter) => {
          return isIdentity(references, filter);
        });

        if (!splitsResults) {
          return;
        }

        context.report({
          messageId: 'arraySeparate',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Array.separate` to split an iterable of `Result`s, not `Array.partition` with the identity.',
    },
    messages: {
      arraySeparate: 'Split an iterable of `Result`s with `Array.separate(results)` (or `Array.separate` in a pipe), not `Array.partition` with the identity as its filter.',
    },
    type: 'suggestion',
  },
});
