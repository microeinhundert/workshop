import { defineRule } from 'vite-plus/lint/plugins';

import { createTypeAliasEnvironment, resolvedTypeMatches, UNKNOWN_TYPE } from '../../shared/lib/type-alias-resolution.ts';

/**
 * Bans named aliases that merely conceal TypeScript's unknown top type.
 */
export const noUnknownTypeAliases = defineRule({
  create: (context) => {
    const environment = createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys);

    return {
      TSTypeAliasDeclaration: (node) => {
        if (!resolvedTypeMatches(node.typeAnnotation, environment, UNKNOWN_TYPE)) {
          return;
        }

        context.report({
          data: {
            alias: node.id.name,
          },
          messageId: 'unknownAlias',
          node: node.id,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow type aliases whose resolved type is unknown; unknown must remain visible at an allowed boundary.',
    },
    messages: {
      unknownAlias: 'Type alias `{{alias}}` hides `unknown`. Keep `unknown` explicit at the parsing boundary or on an allowed `cause` field; otherwise use the parsed owner type.',
    },
    type: 'problem',
  },
});
