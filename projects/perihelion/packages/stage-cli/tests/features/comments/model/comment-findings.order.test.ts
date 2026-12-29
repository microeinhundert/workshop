import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import type { CommentFinding, CommentRule } from '#src/features/comments/model/comment-finding.ts';
import { listedFindings } from '#src/features/comments/model/comment-findings.ts';

/**
 * A finding of a rule on a line.
 */
const finding = (line: number, rule: CommentRule, message = 'wrong'): CommentFinding => {
  return {
    fixable: Option.none(),
    line,
    lines: [line],
    message,
    rule,
  };
};

/**
 * Findings as `<line> <rule>: <message>`, in the order they are listed.
 */
const listed = (findings: readonly CommentFinding[]) => {
  return Array.map(listedFindings(findings), ({ line, message, rule }) => {
    return `${line} ${rule}: ${message}`;
  });
};

describe('The order of the comment findings', () => {
  it('is that of their lines, and on one line that of the rules, whichever was found first', () => {
    const found = [finding(4, 'missing-doc'), finding(2, 'document-path'), finding(2, 'comment-width'), finding(2, 'doc-form'), finding(2, 'unreadable')];

    assert.deepStrictEqual(listed(found), ['2 unreadable: wrong', '2 doc-form: wrong', '2 comment-width: wrong', '2 document-path: wrong', '4 missing-doc: wrong']);
  });

  it('is that they were found in for findings of one rule on one line', () => {
    const found = [finding(2, 'document-path', 'b.md'), finding(2, 'document-path', 'a.md')];

    assert.deepStrictEqual(listed(found), ['2 document-path: b.md', '2 document-path: a.md']);
  });
});
