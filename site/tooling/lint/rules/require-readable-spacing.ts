import { defineRule } from 'vite-plus/lint/plugins';

import { firstLineLocation, hasBlankLineBetween, insertBlankLine } from '../spacing/blank-lines.ts';
import { requiresBlankLine } from '../spacing/spacing-policy.ts';
import { collectAdjacentStatements } from '../spacing/statement-lists.ts';

/**
 * Requires blank lines between declarations and logical statement groups with whitespace-only fixes,
 * keeping consecutive imports, undocumented single-line bindings and overload groups together.
 */
export const requireReadableSpacing = defineRule({
  create: (context) => {
    const { sourceCode } = context;

    return collectAdjacentStatements((adjacentStatements) => {
      for (const statements of adjacentStatements) {
        if (hasBlankLineBetween(statements.previous, statements.next, sourceCode) || !requiresBlankLine(statements, sourceCode)) {
          continue;
        }

        context.report({
          fix: (fixer) => {
            return insertBlankLine(fixer, statements, sourceCode);
          },
          loc: firstLineLocation(statements.next, sourceCode),
          messageId: 'expectedBlankLine',
          node: statements.next,
        });
      }
    });
  },
  meta: {
    docs: {
      description: 'Require readable spacing between declarations and logical statement groups.',
    },
    fixable: 'whitespace',
    hasSuggestions: false,
    messages: {
      expectedBlankLine: 'Expected blank line before this statement.',
    },
    schema: [],
    type: 'layout',
  },
});
