import { Array, type Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * Whether a callee is the member `value.pipe`.
 */
const isPipeMethod: Predicate.Predicate<ESTree.CallExpression['callee']> = (callee) => {
  return callee.type === 'MemberExpression' && isMemberNamed(callee, 'pipe');
};

/**
 * Whether a call is `pipe(…)` (or `Function.pipe(…)`) or `value.pipe(…)`.
 */
const isPipe = (references: References, { callee }: ESTree.CallExpression): boolean => {
  return isReferenceTo(references, callee, ['pipe', 'Function.pipe']) || isPipeMethod(callee);
};

/**
 * Whether an argument is a call of `Effect.flatMap`.
 */
const isFlatMapCall = (references: References, argument: ESTree.Node): boolean => {
  return argument.type === 'CallExpression' && isReferenceTo(references, argument.callee, ['Effect.flatMap']);
};

/**
 * Rejects `Effect.flatMap(…)` as a step of `pipe(…)` or `.pipe(…)`: a step that needs the success of the one before
 * reads as an `Effect.gen` block, where the value is named and the following steps use it.
 */
export const noPipeFlatMap = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isPipe(references, node)) {
          return;
        }

        const flatMaps = Array.filter(node.arguments, (argument) => {
          return isFlatMapCall(references, argument);
        });

        Array.forEach(flatMaps, (argument) => {
          context.report({
            messageId: 'pipeFlatMap',
            node: argument,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow Effect.flatMap as a step of pipe; write the sequence with Effect.gen.',
    },
    messages: {
      pipeFlatMap: 'Do not chain `Effect.flatMap` through `pipe`. Write the steps in `Effect.gen`, binding each result with `yield*`.',
    },
    type: 'suggestion',
  },
});
