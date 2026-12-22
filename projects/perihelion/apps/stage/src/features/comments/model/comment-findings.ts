import { Array, Number, Option, Order, pipe } from 'effect';

import type { CommentFinding } from '#src/features/comments/model/comment-finding.ts';
import { type CommentedSource, commentedSource } from '#src/features/comments/model/commented-source.ts';
import { docForms, missingDocs, wideComments } from '#src/features/comments/model/doc-rules.ts';
import { idleComments } from '#src/features/comments/model/inline-comment-rule.ts';
import { membersInTypeDocs } from '#src/features/comments/model/member-doc-rule.ts';
import { prohibitedProse } from '#src/features/comments/model/prose-rules.ts';
import { DEEPEST_BLOCK } from '#src/features/comments/model/source-declarations.ts';
import { hasFixer } from '#src/features/comments/model/source-language.ts';
import { type SourceText, unpairedBracket } from '#src/features/comments/model/source-text.ts';
import { labelledSpecs } from '#src/features/comments/model/spec-name-rule.ts';
import { strayDocs } from '#src/features/comments/model/stray-doc-rule.ts';

/**
 * The bracket that no other closes or opens, past which the declarations are not to be told from the code.
 */
const lostBracket = ({ source }: CommentedSource): readonly CommentFinding[] => {
  return pipe(
    unpairedBracket(source),
    Option.map(({ line }): CommentFinding => {
      return {
        fixable: Option.none(),
        line,
        lines: [line],
        message: 'this bracket has no pair, so what lies below it is not checked: let both branches of an `#if` open and close what they open.',
        rule: 'unreadable',
      };
    }),
    Option.toArray,
  );
};

/**
 * The blocks nested too deep to read.
 */
const deepBlocks = ({ unread }: CommentedSource): readonly CommentFinding[] => {
  return Array.map(unread, (line) => {
    return {
      fixable: Option.none(),
      line,
      lines: [line],
      message: `the code is nested more than ${DEEPEST_BLOCK} blocks deep from here, so what lies in it is not checked.`,
      rule: 'unreadable',
    };
  });
};

/**
 * The rules, in the order the findings of one line are listed.
 */
const RULES: readonly ((commented: CommentedSource) => readonly CommentFinding[])[] = [lostBracket, deepBlocks, missingDocs, strayDocs, docForms, membersInTypeDocs, idleComments, prohibitedProse, labelledSpecs, wideComments];

/**
 * Findings in the order of their lines.
 */
export const BY_LINE = Order.mapInput(Number.Order, ({ line }: CommentFinding) => {
  return line;
});

/**
 * A finding that `--fix` does not settle, in a language whose comments are written by hand.
 */
const byHand = (finding: CommentFinding): CommentFinding => {
  return {
    ...finding,
    fixable: Option.none(),
  };
};

/**
 * What the rules find wrong with the comments of a file, in the order of its lines.
 */
export const findingsOf = (source: SourceText): readonly CommentFinding[] => {
  const commented = commentedSource(source);

  const findings = Array.flatMap(RULES, (rule) => {
    return rule(commented);
  });

  return Array.sort(hasFixer(source.language) ? findings : Array.map(findings, byHand), BY_LINE);
};
