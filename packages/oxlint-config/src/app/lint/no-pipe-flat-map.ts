import { Array, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isQualifiedMember } from '../../shared/lib/qualified-member.ts';

/**
 * Whether a callee is the identifier `pipe`.
 */
const isPipeFunction: Predicate.Predicate<ESTree.CallExpression['callee']> = (callee) => {
  return isIdentifierNamed(callee, 'pipe');
};

/**
 * Whether a callee is the member `value.pipe`.
 */
const isPipeMethod: Predicate.Predicate<ESTree.CallExpression['callee']> = (callee) => {
  return callee.type === 'MemberExpression' && isMemberNamed(callee, 'pipe');
};

/**
 * Whether a call is `pipe(…)` or `value.pipe(…)`.
 */
const isPipe = ({ callee }: ESTree.CallExpression): boolean => {
  return pipe(isPipeFunction, Predicate.or(isPipeMethod))(callee);
};

/**
 * Whether an argument is a call of `Effect.flatMap`.
 */
const isFlatMapCall = (argument: ESTree.Node): boolean => {
  return argument.type === 'CallExpression' && isQualifiedMember(argument.callee, ['Effect.flatMap']);
};

/**
 * Rejects `Effect.flatMap(…)` as a step of `pipe(…)` or `.pipe(…)`: a step that needs the success of the one before
 * reads as an `Effect.gen` block, where the value is named and the following steps use it.
 */
export const noPipeFlatMap = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (!isPipe(node)) {
          return;
        }

        Array.forEach(Array.filter(node.arguments, isFlatMapCall), (argument) => {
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
