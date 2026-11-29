import { defineRule } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * Bans `Option.map` whose result is thrown away. `map` derives a value; running an effect on a present value is what
 * `Option.match` with `onNone: Function.constVoid` states.
 */
export const noDiscardedOptionMap = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      ExpressionStatement: (node) => {
        if (node.expression.type !== 'CallExpression' || !isReferenceTo(references, node.expression.callee, ['Option.map'])) {
          return;
        }

        context.report({
          messageId: 'discardedOptionMap',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow discarding the result of Option.map; run effects on a present value with Option.match.',
    },
    messages: {
      discardedOptionMap: '`Option.map` derives a value, and this one is thrown away. To run a callback on a present value write `Option.match(option, { onNone: Function.constVoid, onSome })`.',
    },
    type: 'problem',
  },
});
