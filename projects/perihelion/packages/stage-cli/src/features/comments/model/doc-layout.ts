import { type CommentLine, overWidthLines, rewrapLines, strayLines } from '@microeinhundert/oxlint-config/comment-wrap';
import { Array, Boolean, Number, Option, pipe, Predicate, String } from 'effect';

import { type CommentBlock, isSaying, says } from '#src/features/comments/model/comment-block.ts';

/**
 * How many columns a tab takes, as the stage's `.clang-format` sets it.
 */
const TAB = '    ';

/**
 * An indentation as wide as it is shown.
 */
const shown = (indent: string) => {
  return String.replaceAll(indent, '\t', TAB);
};

/**
 * The frame of a doc comment's lines, and of a comment's in slashes.
 */
const FRAMES = {
  doc: ' * ',
  slashes: '// ',
};

/**
 * A comment's lines, each with the frame before its text, as wide as they are shown.
 */
const framed = (texts: readonly string[], indent: string, frame: string): readonly CommentLine[] => {
  return Array.map(texts, (text): CommentLine => {
    return {
      frame: String.concat(shown(indent), String.isEmpty(text) ? String.trimEnd(frame) : frame),
      text,
    };
  });
};

/**
 * A comment's lines filled again to the width, under the indentation as written.
 */
const filled = (texts: readonly string[], indent: string, frame: string): readonly string[] => {
  const width = pipe(indent, shown, String.length);

  return Array.map(rewrapLines(framed(texts, indent, frame)), (line) => {
    return String.concat(indent, String.slice(line, width));
  });
};

/**
 * Whether a comment is a doc comment in the block form: `/**` alone, a line or more
 * of ` * …`, and ` *\/` alone, every star one column right of the opener's slash.
 */
export const isLaidOut = ({ form, indent, isAlone, written }: CommentBlock) => {
  const middle = pipe(written, Array.drop(1), Array.dropRight(1));

  const hasStars = Array.every(middle, (line) => {
    return line === `${indent} *` || String.startsWith(line, `${indent} * `);
  });

  return Boolean.every([form === 'doc', isAlone, Array.isReadonlyArrayNonEmpty(middle), hasStars, Option.contains(Array.head(written), '/**'), Option.contains(Array.last(written), `${indent} */`)]);
};

/**
 * Lines without the empty ones they start with.
 */
const fromFirstSaying = (texts: readonly string[]) => {
  return Array.dropWhile(texts, Predicate.not(isSaying));
};

/**
 * Lines without the empty ones at their start and end.
 */
const withoutEmptyEnds = (texts: readonly string[]): readonly string[] => {
  return pipe(texts, fromFirstSaying, Array.reverse, fromFirstSaying, Array.reverse);
};

/**
 * A comment as a doc comment in the block form, its paragraphs filled to the width, from its opener on.
 */
export const docText = ({ indent, lineBreak, texts }: CommentBlock) => {
  return Array.join(['/**', ...filled(withoutEmptyEnds(texts), indent, FRAMES.doc), `${indent} */`], lineBreak);
};

/**
 * A comment in the form it has, a doc comment's or one in slashes, with its paragraphs filled to the width.
 */
export const wrappedText = (block: CommentBlock) => {
  const { form, indent, lineBreak, texts } = block;

  if (form !== 'doc') {
    return pipe(filled(texts, indent, FRAMES.slashes), Array.join(lineBreak), String.slice(String.length(indent)));
  }

  return docText(block);
};

/**
 * What would end a block inside its text, or a backslash that carries a
 * line in slashes over the next one, whose code the comment then holds.
 */
const ENDS_BLOCK = /\*\/|\\[\t ]*$/mu;

/**
 * What keeps a comment from being written as a doc comment as it stands, in words that follow
 * `since`: none where it has its lines to itself and says something, and nothing it says ends the block early.
 */
export const docObstacle = (block: CommentBlock): Option.Option<string> => {
  const { isAlone, texts } = block;

  if (!isAlone) {
    return Option.some('a person has to tell what it documents');
  }

  if (!says(block)) {
    return Option.some('it says nothing');
  }

  return Option.as(
    Array.findFirst(texts, (text) => {
      return ENDS_BLOCK.test(text);
    }),
    'its text would end the block, or ends a line in a backslash',
  );
};

/**
 * What keeps the paragraphs of a comment from being filled again, in words that follow `since`: a word of a comment in
 * slashes that ends in a backslash, after which a break would carry the comment over the next line.
 */
export const wrapObstacle = ({ form, texts }: CommentBlock): Option.Option<string> => {
  return Option.as(
    Array.findFirst(texts, (text) => {
      return form !== 'doc' && /\\(?:\s|$)/u.test(text);
    }),
    'a break after its backslash would carry the comment over the next line',
  );
};

/**
 * The frame of a comment whose width is checked: a doc comment in the
 * block form, or a comment in slashes that has its lines to itself.
 */
const checkedFrame = (block: CommentBlock): Option.Option<string> => {
  if (isLaidOut(block)) {
    return Option.some(FRAMES.doc);
  }

  if (block.form !== 'slashes' || !block.isAlone) {
    return Option.none();
  }

  return Option.some(FRAMES.slashes);
};

/**
 * The lines of a comment that a search finds in its body, counted
 * in the file; none of a comment whose lines are not checked.
 */
const foundLines = (block: CommentBlock, find: (lines: readonly CommentLine[]) => readonly number[]): readonly number[] => {
  return pipe(
    checkedFrame(block),
    Option.map((frame) => {
      return Array.map(find(framed(block.texts, block.indent, frame)), Number.sum(block.line));
    }),
    Option.getOrElse(Array.empty<number>),
  );
};

/**
 * The lines of a comment that are past the width and that a break could shorten.
 */
export const wideLines = (block: CommentBlock): readonly number[] => {
  return foundLines(block, overWidthLines);
};

/**
 * The lines of a comment that end a paragraph with less than half the width of its widest line.
 */
export const strayEnds = (block: CommentBlock): readonly number[] => {
  return foundLines(block, strayLines);
};
