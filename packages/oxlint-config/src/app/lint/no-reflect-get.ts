import { defineRule } from 'vite-plus/lint/plugins';

import { isGlobalReflectMethodCall } from '../../shared/lib/reflect-method.ts';

/**
 * Bans `Reflect.get`, which bypasses ordinary property access and useful type evidence.
 */
export const noReflectGet = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (!isGlobalReflectMethodCall(context.sourceCode, node.callee, 'get')) {
          return;
        }

        context.report({
          messageId: 'reflectGet',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow Reflect.get; use typed property access or parse dynamic input into a domain type.',
    },
    messages: {
      reflectGet: 'Replace `Reflect.get` with typed property access. Parse dynamic input into a named domain type before reading it.',
    },
    type: 'problem',
  },
});
