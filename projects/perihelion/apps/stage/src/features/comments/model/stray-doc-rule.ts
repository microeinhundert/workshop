import { Array, HashSet, Option, pipe, String } from 'effect';

import { type CommentBlock, linesOf, says } from '#src/features/comments/model/comment-block.ts';
import type { CommentFinding } from '#src/features/comments/model/comment-finding.ts';
import type { CommentedSource } from '#src/features/comments/model/commented-source.ts';
import { headDescription, STANDS_APART } from '#src/features/comments/model/file-description.ts';
import { type SourceText, unpairedBracket } from '#src/features/comments/model/source-text.ts';

/**
 * The offsets of the comments that document a declaration or describe the file.
 */
const documentingOffsets = (commented: CommentedSource): HashSet.HashSet<number> => {
  const docs = Array.map(commented.declarations, ({ doc }) => {
    return doc;
  });

  return pipe(
    [headDescription(commented), ...docs],
    Array.getSomes,
    Array.map(({ start }) => {
      return start;
    }),
    HashSet.fromIterable,
  );
};

/**
 * Whether a comment stands right above a namespace, which no rule asks a comment of and which may carry one.
 */
const isOfNamespace = (source: SourceText, { end }: CommentBlock) => {
  if (STANDS_APART.test(String.slice(source.text, end))) {
    return false;
  }

  return pipe(
    source.code,
    Array.findFirst(({ start, text }) => {
      return start >= end && text !== 'inline';
    }),
    Option.exists(({ text }) => {
      return text === 'namespace';
    }),
  );
};

/**
 * Whether a comment is written as a doc comment on lines of its own.
 */
const isDoc = ({ form, isAlone }: CommentBlock) => {
  return form === 'doc' && isAlone;
};

/**
 * Whether every declaration of a file is read, so a comment that none of them has documents none.
 */
const isReadWhole = ({ source, unread }: CommentedSource) => {
  return Array.isReadonlyArrayEmpty(unread) && Option.isNone(unpairedBracket(source));
};

/**
 * The doc comments that document nothing: above a definition of what a header declares, a type declared ahead or a
 * friend, among the statements of a body, or apart from the code. None in a file that is not read whole.
 */
export const strayDocs = (commented: CommentedSource): readonly CommentFinding[] => {
  if (!isReadWhole(commented)) {
    return [];
  }

  const documenting = documentingOffsets(commented);

  const strays = Array.filter(commented.blocks, (block) => {
    if (!isDoc(block) || !says(block)) {
      return false;
    }

    return !HashSet.has(documenting, block.start) && !isOfNamespace(commented.source, block);
  });

  return Array.map(strays, (block) => {
    const { first, last } = linesOf(block);

    return {
      fixable: Option.none(),
      line: block.line,
      lines: Array.range(first, last),
      message:
        'this doc comment documents no declaration: a definition of what a header declares, a type declared ahead and a friend carry none, a comment that stands apart belongs right above what it documents, and a reason among statements is written in `//`.',
      rule: 'stray-doc',
    };
  });
};
