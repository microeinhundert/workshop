import { defineRule } from 'vite-plus/lint/plugins';

import { isGlobalReflectMethodCall } from '../../shared/lib/reflect-method.ts';

/**
 * Bans `Reflect.apply`, which bypasses ordinary typed function calls.
 */
export const noReflectApply = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (!isGlobalReflectMethodCall(context.sourceCode, node.callee, 'apply')) {
          return;
        }

        context.report({
          messageId: 'reflectApply',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow Reflect.apply; call typed functions directly or model dynamic dispatch behind an interface.',
    },
    messages: {
      reflectApply: 'Replace `Reflect.apply` with a typed function call. Model dynamic dispatch behind a named interface.',
    },
    type: 'problem',
  },
});
