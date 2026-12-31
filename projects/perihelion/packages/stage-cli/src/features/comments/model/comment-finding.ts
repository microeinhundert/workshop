import { Array, Function, Option, Tuple } from 'effect';

import { haveChanged, type LineRange } from '#src/features/comments/model/changed-lines.ts';

/**
 * The rules a comment of the stage's sources keeps, each by the name a
 * finding carries, in the order the findings of one line are listed.
 */
export const COMMENT_RULES = Tuple.make('unreadable', 'missing-doc', 'stray-doc', 'doc-form', 'member-doc', 'inline-comment', 'history', 'section-citation', 'spec-name', 'comment-width', 'comment-balance', 'document-path');

/**
 * The name of a rule.
 */
export type CommentRule = (typeof COMMENT_RULES)[number];

/**
 * The rules on how a comment is laid out, which the whole source keeps: `--fix` settles
 * them in every language but C#, all but the first. A file that cannot be read on is
 * among them, since nobody can say how the comments below that place are laid out.
 */
const LAYOUT_RULES: readonly CommentRule[] = ['unreadable', 'doc-form', 'comment-width', 'comment-balance'];

/**
 * Whether a finding is of a comment's layout, or keeps it from
 * being checked, and not of what it says or that there is none.
 */
export const isOfLayout = ({ rule }: CommentFinding) => {
  return Array.contains(LAYOUT_RULES, rule);
};

/**
 * What a rule finds wrong in a file: where, what, and what to write instead.
 */
export interface CommentFinding {
  /**
   * The lines of the comment that `--fix` lays out to settle it, none where only a person can.
   */
  readonly fixable: Option.Option<LineRange>;
  /**
   * The line it is reported at, counted from 1.
   */
  readonly line: number;
  /**
   * The lines it stands on, that one among them: a change of any may have made it.
   */
  readonly lines: readonly number[];
  readonly message: string;
  readonly rule: CommentRule;
}

/**
 * Whether some changes on the lines of a finding made it. The balance of a comment that `--fix`
 * lays out is made by none but one of the whole comment, since a change of one line is not to blame
 * for how the others are broken. That of one laid out by hand is made by a change of its stray line
 * alone, so one that another line of the paragraph made is told only without the changes.
 */
const isMadeBy = (changes: readonly LineRange[]) => {
  return ({ fixable, rule }: CommentFinding) => {
    if (rule !== 'comment-balance') {
      return true;
    }

    return Option.match(fixable, {
      onNone: Function.constTrue,
      onSome: (comment) => {
        return haveChanged(changes, comment);
      },
    });
  };
};

/**
 * A finding as it concerns some changes of its file, at the first line of it that has changed: none
 * where none has, or where they did not make it. A file that cannot be read on concerns every change.
 */
export const findingAmong = (changes: readonly LineRange[]) => {
  return (finding: CommentFinding): Option.Option<CommentFinding> => {
    const changed = Array.findFirst(finding.lines, (line) => {
      return haveChanged(changes, {
        first: line,
        last: line,
      });
    });

    const among = Option.map(changed, (line): CommentFinding => {
      return {
        ...finding,
        line,
      };
    });

    return Option.orElse(Option.filter(among, isMadeBy(changes)), () => {
      return Option.liftPredicate(finding, ({ rule }) => {
        return rule === 'unreadable';
      });
    });
  };
};
