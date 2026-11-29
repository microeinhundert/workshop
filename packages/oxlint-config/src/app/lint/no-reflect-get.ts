import { defineRule } from 'vite-plus/lint/plugins';

import { globalReferences, isReferenceTo } from '../../shared/lib/references.ts';

/**
 * Bans `Reflect.get`, which bypasses ordinary property access and useful type evidence.
 */
export const noReflectGet = defineRule({
  create: (context) => {
    const references = globalReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ['Reflect.get'])) {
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
