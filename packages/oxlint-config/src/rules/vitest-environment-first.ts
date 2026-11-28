import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * A comment line that picks a test file's Vitest environment, such as `// @vitest-environment happy-dom`, as a line
 * comment or as a line of a block comment.
 */
const ENVIRONMENT_DOCBLOCK = /^\s*\*?\s*@vitest-environment\s/mu;

/**
 * Whether a comment picks the Vitest environment yet comes after the file's first statement.
 */
const isLateEnvironmentDocblock = (comment: ESTree.Comment, first: ESTree.Node): boolean => {
  return ENVIRONMENT_DOCBLOCK.test(comment.value) && comment.start > first.start;
};

/**
 * Requires the `@vitest-environment` docblock of a test file before its first statement. Vitest reads it anywhere in
 * the file, but Oxfmt's import sorting carries a comment along with the import it precedes, so a docblock that sits
 * among the imports drifts below the first one, where a reader no longer sees it as the file's header.
 */
export const vitestEnvironmentFirst = defineRule({
  create: (context) => {
    return {
      Program: (program) => {
        const first = Array.head(program.body);

        if (Option.isNone(first)) {
          return;
        }

        Array.forEach(
          Array.filter(context.sourceCode.getAllComments(), (comment) => {
            return isLateEnvironmentDocblock(comment, first.value);
          }),
          (comment) => {
            context.report({
              messageId: 'lateEnvironment',
              node: comment,
            });
          },
        );
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the `@vitest-environment` docblock on the first line of a test file.',
    },
    messages: {
      lateEnvironment: 'Put the `@vitest-environment` docblock before the first statement of the file, on its first line.',
    },
    type: 'suggestion',
  },
});
