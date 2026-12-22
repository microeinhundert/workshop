/**
 * The rules a comment of the stage's sources keeps, each by the name a finding carries.
 */
export type CommentRule = 'comment-width' | 'doc-form' | 'history' | 'inline-comment' | 'member-doc' | 'missing-doc' | 'section-citation' | 'unreadable';

/**
 * What a rule finds wrong in a file: where, what, and what to write instead.
 */
export interface CommentFinding {
  /**
   * Whether `--fix` settles it.
   */
  readonly isFixable: boolean;
  /**
   * The line it stands on, counted from 1.
   */
  readonly line: number;
  readonly message: string;
  readonly rule: CommentRule;
}
