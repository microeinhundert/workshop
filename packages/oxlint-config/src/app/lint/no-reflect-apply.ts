import { defineRule } from 'vite-plus/lint/plugins';

import { globalReferences, isReferenceTo } from '../../shared/lib/references.ts';

/**
 * Bans `Reflect.apply`, which bypasses ordinary typed function calls.
 */
export const noReflectApply = defineRule({
  create: (context) => {
    const references = globalReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ['Reflect.apply'])) {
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
