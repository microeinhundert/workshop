import { Array } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { unreasonedSuppressions } from '../../shared/lib/suppression-comments.ts';

/**
 * A comment as the shared list reads it, with the place to report it at.
 */
const placedComment = ({ loc, type, value }: ESTree.Comment) => {
  return {
    firstLine: loc.start.line,
    isBlock: type === 'Block',
    lastLine: loc.end.line,
    loc,
    text: value,
  };
};

/**
 * Reports each comment of a file that silences a tool and gives no reason.
 */
const checkComments = (context: Context): void => {
  const comments = Array.map(context.sourceCode.getAllComments(), placedComment);

  Array.forEach(unreasonedSuppressions(comments, 'script'), ({ comment, directive, remedy }) => {
    context.report({
      data: {
        directive,
        remedy,
      },
      loc: comment.loc,
      messageId: 'unreasoned',
    });
  });
};

/**
 * Requires a comment that silences a tool (Oxlint, React Doctor, TypeScript, the Effect diagnostics, the formatter,
 * coverage, Vite) to give its reason: at least two words that say more than the directive and the rules it names. An
 * `oxlint-disable` that names no rule silences this rule with the rest, so the `suppression-reasons` Check of
 * `@microeinhundert/repository-checks` reads such a file, and every file Oxlint does not read, by the same list.
 */
export const requireSuppressionReason = defineRule({
  create: (context) => {
    return {
      Program: () => {
        checkComments(context);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a comment that silences a tool to give its reason.',
    },
    messages: {
      unreasoned: '`{{directive}}` silences a tool without a reason. {{remedy}} Better, fix what the tool reports.',
    },
    type: 'problem',
  },
});
