import { Array, Number, Option, Order, pipe } from 'effect';

import { COMMENT_RULES, type CommentFinding, type CommentRule } from '#src/features/comments/model/comment-finding.ts';
import { type CommentedSource, commentedSource } from '#src/features/comments/model/commented-source.ts';
import { docForms, missingDocs, unbalancedComments, wideComments } from '#src/features/comments/model/doc-rules.ts';
import { hasFixer } from '#src/features/comments/model/fixer-languages.ts';
import { idleComments } from '#src/features/comments/model/inline-comment-rule.ts';
import { membersInTypeDocs } from '#src/features/comments/model/member-doc-rule.ts';
import { prohibitedProse } from '#src/features/comments/model/prose-rules.ts';
import { DEEPEST_BLOCK } from '#src/features/comments/model/source-declarations.ts';
import { labelledSpecs } from '#src/features/comments/model/spec-name-rule.ts';
import { strayDocs } from '#src/features/comments/model/stray-doc-rule.ts';
import { type SourceText, unpairedBracket } from '#src/features/sources/model/source-text.ts';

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
 * The rules, each reading a whole file.
 */
const RULES: readonly ((commented: CommentedSource) => readonly CommentFinding[])[] = [lostBracket, deepBlocks, missingDocs, strayDocs, docForms, membersInTypeDocs, idleComments, prohibitedProse, labelledSpecs, wideComments, unbalancedComments];

/**
 * A finding with its place among those it was found with.
 */
interface PlacedFinding {
  readonly finding: CommentFinding;
  readonly place: number;
}

/**
 * The place of a rule in the order its findings are listed.
 */
const rulePlace = (rule: CommentRule) => {
  return Array.takeWhile(COMMENT_RULES, (name) => {
    return name !== rule;
  }).length;
};

/**
 * Findings by line, those of one line by rule, and those of one rule there as they were found: the order itself says
 * so, since `Array.sort` does not promise to keep equal ones as they stood.
 */
const BY_LINE_AND_RULE = Order.combineAll<PlacedFinding>([
  Order.mapInput(Number.Order, ({ finding }) => {
    return finding.line;
  }),
  Order.mapInput(Number.Order, ({ finding }) => {
    return rulePlace(finding.rule);
  }),
  Order.mapInput(Number.Order, ({ place }) => {
    return place;
  }),
]);

/**
 * The findings of a file in the order they are listed: by line,
 * and those of one line by rule, whichever was found first.
 */
export const listedFindings = (findings: readonly CommentFinding[]): readonly CommentFinding[] => {
  const placed = Array.map(findings, (finding, place): PlacedFinding => {
    return {
      finding,
      place,
    };
  });

  return Array.map(Array.sort(placed, BY_LINE_AND_RULE), ({ finding }) => {
    return finding;
  });
};

/**
 * A finding that the fixer does not settle, in a language whose comments are written by hand, and that says so.
 */
const byHand = (finding: CommentFinding): CommentFinding => {
  if (Option.isNone(finding.fixable)) {
    return finding;
  }

  return {
    ...finding,
    fixable: Option.none(),
    message: `${finding.message} (by hand, as every comment of C#)`,
  };
};

/**
 * What the rules find wrong with the comments of a file, in the order it is listed ({@link listedFindings}).
 */
export const findingsOf = (source: SourceText): readonly CommentFinding[] => {
  const commented = commentedSource(source);

  const findings = Array.flatMap(RULES, (rule) => {
    return rule(commented);
  });

  return listedFindings(hasFixer(source.language) ? findings : Array.map(findings, byHand));
};
