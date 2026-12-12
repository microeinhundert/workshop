import { Predicate } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * The function that merges two structs.
 */
const ASSIGN = ['Struct.assign'];

/**
 * Rejects `Struct.assign` called with more than two arguments: it merges the first two structs and ignores the rest.
 * TypeScript refuses the call (TS2554), but JavaScript, an `any` or a spread of arguments runs it and loses the data.
 * Merge more structs with one call per struct (`Struct.assign(Struct.assign(a, b), c)`, or a pipe).
 */
export const noStructAssignExtraArgument = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (Predicate.isTupleOfAtLeast(node.arguments, 3) && isReferenceTo(references, node.callee, ASSIGN)) {
          context.report({
            messageId: 'extraArgument',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `Struct.assign` called with more than two arguments, which silently ignores the third.',
    },
    messages: {
      extraArgument: '`Struct.assign(a, b)` merges two structs and ignores every further argument. Merge a third with another call: `Struct.assign(Struct.assign(a, b), c)`, or in a pipe.',
    },
    type: 'problem',
  },
});
