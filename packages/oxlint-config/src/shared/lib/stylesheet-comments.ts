import { Array, Boolean, Option, pipe, String } from 'effect';

/**
 * A string or a comment of a stylesheet, so a comment opener inside a string is read as part of the string. A comment
 * left open runs to the end of the stylesheet, as CSS reads it.
 */
const TOKEN_PATTERN = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\/\*[\s\S]*?(?:\*\/|$)/gu;

/**
 * Whether a text holds nothing but whitespace.
 */
const isBlank = (text: string): boolean => {
  return pipe(text, String.trim, String.isEmpty);
};

/**
 * Whether a comment takes the multi-line block form of a TypeScript doc comment: nothing but its indentation before it
 * and nothing after it on their lines, `/**` alone on its line, at least one line of text after ` * ` (a blank one as
 * ` *`), and ` *\/` alone on its line, every star one column right of the opener's slash.
 */
const isDocComment = (indent: string, comment: string, rest: string): boolean => {
  if (!Boolean.every([isBlank(indent), isBlank(rest)])) {
    return false;
  }

  const lines = pipe(comment, String.split('\n'));
  const textLines = pipe(lines, Array.drop(1), Array.dropRight(1));

  return Boolean.every([
    Array.headNonEmpty(lines) === '/**',
    Array.lastNonEmpty(lines) === `${indent} */`,
    Array.isReadonlyArrayNonEmpty(textLines),
    Array.every(textLines, (line) => {
      return line === `${indent} *` || pipe(line, String.startsWith(`${indent} * `));
    }),
  ]);
};

/**
 * The text of a stylesheet's line from its start up to an offset.
 */
const lineBefore = (css: string, offset: number): string => {
  return pipe(css, String.slice(0, offset), String.split('\n'), Array.lastNonEmpty);
};

/**
 * The text of a stylesheet's line from an offset to its end.
 */
const lineAfter = (css: string, offset: number): string => {
  return pipe(css, String.slice(offset), String.split('\n'), Array.headNonEmpty);
};

/**
 * Whether a string or comment of a stylesheet, found at an offset, is a comment in any form but that of a TypeScript
 * doc comment.
 */
const isStrayComment = (css: string, token: string, offset: number): boolean => {
  return pipe(token, String.startsWith('/*')) && !isDocComment(lineBefore(css, offset), token, lineAfter(css, offset + token.length));
};

/**
 * The lines, counted from 1, on which each comment of a stylesheet that does not take the form of a TypeScript doc
 * comment opens (apps/site/CONVENTIONS.md): a comment on one line, one that opens with `/*` or with text after `/**`,
 * one after a declaration on its line, a line of text without its ` * `, and a closer that does not stand alone.
 */
export const strayCommentLines = (css: string): readonly number[] => {
  return pipe(
    css,
    String.matchAll(TOKEN_PATTERN),
    Array.fromIterable,
    Array.flatMap((match) => {
      return pipe(
        Option.fromNullishOr(match.index),
        Option.filter((offset) => {
          return isStrayComment(css, match[0], offset);
        }),
        Option.map((offset) => {
          return pipe(css, String.slice(0, offset), String.split('\n'), Array.length);
        }),
        Option.toArray,
      );
    }),
  );
};
