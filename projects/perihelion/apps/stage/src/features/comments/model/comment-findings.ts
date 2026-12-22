import { Array, Number, Option, Order, pipe } from 'effect';

import type { CommentFinding } from '#src/features/comments/model/comment-finding.ts';
import { type CommentedSource, commentedSource } from '#src/features/comments/model/commented-source.ts';
import { docForms, missingDocs, wideComments } from '#src/features/comments/model/doc-rules.ts';
import { idleComments } from '#src/features/comments/model/inline-comment-rule.ts';
import { membersInTypeDocs } from '#src/features/comments/model/member-doc-rule.ts';
import { prohibitedProse } from '#src/features/comments/model/prose-rules.ts';
import { type SourceText, unpairedBracket } from '#src/features/comments/model/source-text.ts';

/**
 * The bracket that no other closes or opens, past which the declarations are not to be told from the code.
 */
const lostBracket = ({ source }: CommentedSource): readonly CommentFinding[] => {
  return pipe(
    unpairedBracket(source),
    Option.map(({ line }): CommentFinding => {
      return {
        isFixable: false,
        line,
        message: 'this bracket has no pair, so what lies below it is not checked: let both branches of an `#if` open and close what they open.',
        rule: 'unreadable',
      };
    }),
    Option.toArray,
  );
};

/**
 * The rules, in the order the findings of one line are listed.
 */
const RULES: readonly ((commented: CommentedSource) => readonly CommentFinding[])[] = [lostBracket, missingDocs, docForms, membersInTypeDocs, idleComments, prohibitedProse, wideComments];

/**
 * Findings in the order of their lines.
 */
const BY_LINE = Order.mapInput(Number.Order, ({ line }: CommentFinding) => {
  return line;
});

/**
 * What the rules find wrong with the comments of a file, in the order of its lines.
 */
export const findingsOf = (source: SourceText): readonly CommentFinding[] => {
  const commented = commentedSource(source);

  return Array.sort(
    Array.flatMap(RULES, (rule) => {
      return rule(commented);
    }),
    BY_LINE,
  );
};
