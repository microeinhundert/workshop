import { Array, Option, pipe, String } from 'effect';

import type { CommentFinding } from '#src/features/comments/model/comment-finding.ts';
import type { CommentedSource } from '#src/features/comments/model/commented-source.ts';
import { afterGroup } from '#src/features/comments/model/declaration-head.ts';
import { piecesOf } from '#src/features/comments/model/list-pieces.ts';
import { type CodeToken, type SourceText, tokenAt, tokensBetween } from '#src/features/sources/model/source-text.ts';

/**
 * The calls that name a group or a case of a specification with their first argument, before the code they run.
 */
const NAMING_CALL = /^x?(?:Describe|(?:Latent)?It)$/u;

/**
 * The macros that name a specification or a test among their arguments.
 */
const NAMING_MACRO = /^(?:BEGIN_)?DEFINE_SPEC$|^IMPLEMENT_\w*AUTOMATION_TEST$/u;

/**
 * An issue's number in a name.
 */
const ISSUE_NUMBER = /#\d{2,5}\b/u;

/**
 * The index the name of a specification, a group or a case ends before, read
 * from the bracket after the call that gives it; none for any other call.
 */
const nameEnd = (source: SourceText, index: number): Option.Option<number> => {
  const { text } = tokenAt(source, index);
  const end = afterGroup(source, index + 1) - 1;

  if (NAMING_MACRO.test(text)) {
    return Option.some(end);
  }

  if (!NAMING_CALL.test(text) || tokenAt(source, index + 1).text !== '(') {
    return Option.none();
  }

  return pipe(
    Array.get(piecesOf(source, index + 2, end), 1),
    Option.map(Array.headNonEmpty),
    Option.orElse(() => {
      return Option.some(end);
    }),
  );
};

/**
 * An issue's number in a piece of a name, none in a piece that is no text.
 */
const issueNumber = ({ kind, line, text }: CodeToken) => {
  if (kind !== 'literal') {
    return Option.none();
  }

  return Option.map(String.match(text, ISSUE_NUMBER), ([number]) => {
    return {
      line,
      number,
    };
  });
};

/**
 * The finding of an issue's number in the name that a call at an index gives, none
 * where it gives none or a name without one. A name may be a text in several pieces.
 */
const labelledName = (source: SourceText, index: number): Option.Option<CommentFinding> => {
  return pipe(
    nameEnd(source, index),
    Option.flatMap((end) => {
      return Array.findFirst(tokensBetween(source, index + 2, end), issueNumber);
    }),
    Option.map(({ line, number }) => {
      return {
        fixable: Option.none(),
        line,
        lines: Array.range(tokenAt(source, index).line, line),
        message: `\`${number}\` labels a specification: say in its name what the code does now; the issue belongs in the commit.`,
        rule: 'spec-name',
      };
    }),
  );
};

/**
 * The names of specifications, groups and cases that carry an issue's number, which
 * `docs/conventions/tests.md#what-a-test-states` has no test's name do.
 */
export const labelledSpecs = ({ source }: CommentedSource): readonly CommentFinding[] => {
  return Array.flatMap(source.code, (_token, index) => {
    return Option.toArray(labelledName(source, index));
  });
};
