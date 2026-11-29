import { Array, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * A comment line that picks a test file's Vitest environment, such as `// @vitest-environment happy-dom`, as a line
 * comment or as a line of a block comment.
 */
const ENVIRONMENT_DOCBLOCK = /^\s*\*?\s*@vitest-environment\s/mu;

/**
 * Whether an environment docblock comes after the file's first statement.
 */
const isLateEnvironmentDocblock = (comment: ESTree.Comment, first: ESTree.Node): boolean => {
  return comment.start > first.start;
};

/**
 * Whether the docblock ends right above the next line of code, with no blank line between them.
 */
const isAttached = (comment: ESTree.Comment, text: string): boolean => {
  return !pipe(text, String.startsWith('\n\n', comment.end)) && comment.end < String.trimEnd(text).length;
};

/**
 * Requires the `@vitest-environment` docblock of a test file before its first statement, set apart from it by a blank
 * line. Vitest reads it anywhere in the file, but Oxfmt's import sorting carries a comment along with the import it
 * precedes, so a docblock right above an import drifts below the first one whenever the sort moves that import, where
 * a reader no longer sees it as the file's header.
 */
export const vitestEnvironmentFirst = defineRule({
  create: (context) => {
    return {
      Program: (program) => {
        const first = Array.head(program.body);

        if (Option.isNone(first)) {
          return;
        }

        const environmentDocblocks = Array.filter(context.sourceCode.getAllComments(), (comment) => {
          return ENVIRONMENT_DOCBLOCK.test(comment.value);
        });

        Array.forEach(environmentDocblocks, (comment) => {
          if (isLateEnvironmentDocblock(comment, first.value)) {
            context.report({
              messageId: 'lateEnvironment',
              node: comment,
            });

            return;
          }

          if (isAttached(comment, context.sourceCode.text)) {
            context.report({
              messageId: 'attachedEnvironment',
              node: comment,
            });
          }
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the `@vitest-environment` docblock on the first line of a test file.',
    },
    messages: {
      attachedEnvironment: 'Leave a blank line after the `@vitest-environment` docblock, so import sorting cannot carry it along with the first import.',
      lateEnvironment: 'Put the `@vitest-environment` docblock before the first statement of the file, on its first line.',
    },
    type: 'suggestion',
  },
});
