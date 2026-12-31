import { Array, Function, HashSet, Option, pipe, type Predicate, String, Tuple } from 'effect';

import type { CommentBlock } from '#src/features/comments/model/comment-block.ts';
import { type CommentedSource, commentedSource } from '#src/features/comments/model/commented-source.ts';
import { docObstacle, docText, strayEnds, wideLines, wrapObstacle, wrappedText } from '#src/features/comments/model/doc-layout.ts';
import { misformedDocs } from '#src/features/comments/model/doc-rules.ts';
import { hasFixer } from '#src/features/comments/model/fixer-languages.ts';
import type { SourceText } from '#src/features/sources/model/source-text.ts';

/**
 * The offsets of the comments that are to be written as doc comments:
 * those that document something in another form and can stand as a block.
 */
const docsToWrite = (commented: CommentedSource): HashSet.HashSet<number> => {
  return HashSet.fromIterable(
    Array.flatMap(misformedDocs(commented), ({ block }) => {
      if (Option.isSome(docObstacle(block))) {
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

  if (Array.isReadonlyArrayEmpty([...wideLines(block), ...strayEnds(block)]) || Option.isSome(wrapObstacle(block))) {
    return Option.none();
  }

  return Option.some(wrappedText(block));
};

/**
 * A file's text with its comments laid out: every comment that documents something as a
 * block of its own, and every paragraph that is too wide or ends in a stray line balanced.
 * Nothing but comments and the breaks and indentation inside them changes. A comment that is not to be laid out
 * stays as it is, and so does a file in a language whose comments are written by hand.
 */
export const fixedText = (source: SourceText, shouldLayOut: Predicate.Predicate<CommentBlock> = Function.constTrue): string => {
  if (!hasFixer(source.language)) {
    return source.text;
  }

  const commented = commentedSource(source);
  const toWrite = docsToWrite(commented);

  const [last, pieces] = Array.mapAccum(commented.blocks, 0, (from, block) => {
    return Tuple.make(
      block.end,
      String.concat(
        String.slice(source.text, from, block.start),
        pipe(
          replacement(block, toWrite),
          Option.filter(() => {
            return shouldLayOut(block);
          }),
          Option.getOrElse(() => {
            return String.slice(source.text, block.start, block.end);
          }),
        ),
      ),
    );
  });

  return String.concat(Array.join(pieces, ''), String.slice(source.text, last));
};
