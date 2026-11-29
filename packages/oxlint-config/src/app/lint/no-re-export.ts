import { Predicate } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

/**
 * Bans re-exports (`export * from`, `export { name } from`), the stuff of barrels: a module exports what it declares,
 * and its users import each name from the module that declares it.
 */
export const noReExport = defineRule({
  create: (context) => {
    return {
      ExportAllDeclaration: (node) => {
        context.report({
          messageId: 'reExport',
          node,
        });
      },
      ExportNamedDeclaration: (node) => {
        if (Predicate.isNull(node.source)) {
          return;
        }

        context.report({
          messageId: 'reExport',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow re-exports; import each name from the module that declares it.',
    },
    messages: {
      reExport: 'Remove this re-export. Import the name from the module that declares it instead of from a barrel.',
    },
    type: 'suggestion',
  },
});
