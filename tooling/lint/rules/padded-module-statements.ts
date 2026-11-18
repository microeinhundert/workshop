import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * Smallest line distance between two statements that leaves one empty line between them.
 */
const PADDED_LINE_DISTANCE = 2;

/**
 * Whether two adjacent top-level statements may stay together without an empty line.
 * Only consecutive imports form a group.
 */
const mayTouch = (previous: ESTree.Node, next: ESTree.Node): boolean => {
  return previous.type === 'ImportDeclaration' && next.type === 'ImportDeclaration';
};

/**
 * Requires one empty line between top-level module definitions; consecutive imports stay grouped.
 */
export const paddedModuleStatements = defineRule({
  create: (context) => {
    /**
     * First line of a statement including its leading comments, which belong to the statement they document.
     */
    const firstLineOf = (statement: ESTree.Node): number => {
      return context.sourceCode.getCommentsBefore(statement).at(0)?.loc.start.line ?? statement.loc.start.line;
    };

    /**
     * Reports `next` when it directly follows `previous` without an empty line, with a fix that inserts one.
     */
    const requirePadding = (previous: ESTree.Node, next: ESTree.Node) => {
      if (mayTouch(previous, next) || firstLineOf(next) - previous.loc.end.line >= PADDED_LINE_DISTANCE) {
        return;
      }
      context.report({
        fix: (fixer) => {
          return fixer.insertTextAfterRange(previous.range, '\n');
        },
        messageId: 'missing',
        node: next,
      });
    };

    return {
      Program: (program) => {
        for (const [index, next] of program.body.entries()) {
          const previous = program.body[index - 1];
          if (previous !== undefined) {
            requirePadding(previous, next);
          }
        }
      },
    };
  },
  meta: {
    fixable: 'whitespace',
    messages: {
      missing: 'Separate top-level module definitions with one empty line.',
    },
  },
});
