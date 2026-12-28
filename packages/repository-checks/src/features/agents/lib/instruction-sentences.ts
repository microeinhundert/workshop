import { Array, Function, Option, pipe, Result, String } from 'effect';

import { type ProseLine, proseLines } from '#src/shared/lib/prose-lines.ts';

/**
 * The line of dashes that opens and closes the frontmatter of a document.
 */
const FRONTMATTER_FENCE = '---';

/**
 * What marks a line as a list item, a quotation or a heading, before its text.
 */
const LINE_MARKER = /^\s*(?:(?:[-*>]|\d+\.|#+)\s+)*/u;

/**
 * A Markdown link, read as its text.
 */
const LINK = /!?\[([^\]]*)\]\([^)]*\)/gu;

/**
 * The marks of emphasis and of inline code.
 */
const MARKS = /[*`]/gu;

/**
 * The end of a sentence or of a clause that could stand as one: its punctuation, then a space.
 */
const SENTENCE_END = /(?<=[.!?:;])\s+/u;

/**
 * A text with each Markdown link read as its text.
 */
export const linksAsText = (text: string): string => {
  return pipe(text, String.replaceAll(LINK, '$1'));
};

/**
 * The number of the last line of a document's frontmatter, 0 for a document without one.
 */
const frontmatterEnd = (text: string): number => {
  const lines = String.split(text, '\n');

  if (Array.headNonEmpty(lines) !== FRONTMATTER_FENCE) {
    return 0;
  }

  return pipe(
    Array.findFirstIndex(Array.tailNonEmpty(lines), (line) => {
      return line === FRONTMATTER_FENCE;
    }),
    Option.match({
      onNone: Function.constant(0),
      onSome: (index) => {
        return index + 2;
      },
    }),
  );
};

/**
 * The lines of a document's prose after its frontmatter.
 */
const bodyLines = (text: string): readonly ProseLine[] => {
  const end = frontmatterEnd(text);

  return Array.filter(proseLines(text), ({ line }) => {
    return line > end;
  });
};

/**
 * The sentences of a document's prose as a reader hears them, each with the number of its line: without code blocks,
 * frontmatter, list markers, emphasis, the marks of inline code and the targets of links. A clause that ends in a colon
 * or a semicolon counts as a sentence of its own.
 */
export const instructionSentences = (text: string): readonly ProseLine[] => {
  return Array.flatMap(bodyLines(text), ({ line, text: content }) => {
    return pipe(
      content,
      String.replace(LINE_MARKER, ''),
      linksAsText,
      String.replaceAll(MARKS, ''),
      String.split(SENTENCE_END),
      Array.filterMap((sentence) => {
        const trimmed = String.trim(sentence);

        if (String.isEmpty(trimmed)) {
          return Result.failVoid;
        }

        return Result.succeed({
          line,
          text: trimmed,
        });
      }),
    );
  });
};

/**
 * Whether a sentence says that its file adds to the root `AGENTS.md`, as the opening of every nested one does.
 */
export const isAddingToRoot = (sentence: string): boolean => {
  return /\badds? to the root\b/iu.test(sentence);
};
