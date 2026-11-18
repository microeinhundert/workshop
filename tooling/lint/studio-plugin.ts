import { definePlugin, defineRule } from 'vite-plus/lint/plugins';

const noReturnTernary = defineRule({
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

/** Studio conventions that no built-in Oxlint rule expresses. */
export default definePlugin({
  meta: { name: 'studio' },
  rules: { 'no-return-ternary': noReturnTernary },
});
