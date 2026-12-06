import { Array } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { firstLineLocation, hasBlankLineBetween, insertBlankLine } from '../../features/spacing/lib/blank-lines.ts';
import { requiresBlankLine } from '../../features/spacing/lib/spacing-policy.ts';
import { type AdjacentStatements, collectAdjacentStatements } from '../../features/spacing/lib/statement-lists.ts';

/**
 * Requires blank lines between declarations, class members and logical statement groups with whitespace-only fixes,
 * keeping consecutive imports, undocumented single-line bindings and fields, and overload groups together. A statement
 * counts as single-line only where the formatter keeps it on one line, so `vp fmt` never breaks one into a multiline
 * statement that lacks the blank lines around it (#1358).
 */
export const requireReadableSpacing = defineRule({
  create: (context) => {
    const { sourceCode } = context;

    /**
     * Reports the second statement of a pair that needs a blank line before it and has none.
     */
    const checkPair = (statements: AdjacentStatements) => {
      if (hasBlankLineBetween(statements.previous, statements.next, sourceCode) || !requiresBlankLine(statements, sourceCode)) {
        return;
      }

      context.report({
        fix: (fixer) => {
          return insertBlankLine(fixer, statements, sourceCode);
        },
        loc: firstLineLocation(statements.next, sourceCode),
        messageId: 'expectedBlankLine',
        node: statements.next,
      });
    };

    return collectAdjacentStatements((adjacentStatements) => {
      Array.forEach(adjacentStatements, checkPair);
    });
  },
  meta: {
    docs: {
      description: 'Require readable spacing between declarations and logical statement groups.',
    },
    fixable: 'whitespace',
    hasSuggestions: false,
    messages: {
      expectedBlankLine: 'Expected a blank line before this statement; `npm run lint -- --fix` in the package inserts it.',
    },
    schema: [],
    type: 'layout',
  },
});
