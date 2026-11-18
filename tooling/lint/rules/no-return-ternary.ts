import { defineRule } from 'vite-plus/lint/plugins';

/**
 * Rejects `return condition ? a : b`; the exceptional branch returns early and the happy path last.
 */
export const noReturnTernary = defineRule({
  create: (context) => {
    return {
      ReturnStatement: (node) => {
        if (node.argument?.type !== 'ConditionalExpression') {
          return;
        }

        context.report({ messageId: 'noReturnTernary', node: node.argument });
      },
    };
  },
  meta: {
    messages: {
      noReturnTernary: 'Return the exceptional branch early and the happy path last instead of returning a ternary.',
    },
  },
});
