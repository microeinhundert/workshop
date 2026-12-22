import { Array, HashSet, Option, pipe, String, Tuple } from 'effect';

import type { CommentBlock } from '#src/features/comments/model/comment-block.ts';
import { type CommentedSource, commentedSource } from '#src/features/comments/model/commented-source.ts';
import { canBeDoc, canBeWrapped, docText, firstWideLine, wrappedText } from '#src/features/comments/model/doc-layout.ts';
import { misformedDocs } from '#src/features/comments/model/doc-rules.ts';
import type { SourceText } from '#src/features/comments/model/source-text.ts';

/**
 * The offsets of the comments that are to be written as doc comments: those that document something in another form
 * and can stand as a block.
 */
const docsToWrite = (commented: CommentedSource): HashSet.HashSet<number> => {
  return HashSet.fromIterable(
    Array.flatMap(misformedDocs(commented), ({ block }) => {
      if (!canBeDoc(block)) {
        return [];
      }

      return [block.start];
    }),
  );
};

/**
 * What a comment is replaced by, none for one that stays as it is.
 */
const replacement = (block: CommentBlock, toWrite: HashSet.HashSet<number>): Option.Option<string> => {
  if (HashSet.has(toWrite, block.start)) {
    return Option.some(docText(block));
  }

  if (Option.isNone(firstWideLine(block)) || !canBeWrapped(block)) {
    return Option.none();
  }

  return Option.some(wrappedText(block));
};

/**
 * A file's text with its comments laid out: every comment that documents something as a block of its own, and every
 * wide paragraph wrapped at the width. Nothing but comments and the breaks and indentation inside them changes.
 */
export const fixedText = (source: SourceText): string => {
  const commented = commentedSource(source);
  const toWrite = docsToWrite(commented);

  const [last, pieces] = Array.mapAccum(commented.blocks, 0, (from, block) => {
    return Tuple.make(
      block.end,
      String.concat(
        String.slice(source.text, from, block.start),
        pipe(
          replacement(block, toWrite),
          Option.getOrElse(() => {
            return String.slice(source.text, block.start, block.end);
          }),
        ),
      ),
    );
  });

  return String.concat(Array.join(pieces, ''), String.slice(source.text, last));
};
