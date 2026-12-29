import { Array, Number, Option, pipe, String } from 'effect';

import type { CommentBlock } from '#src/features/comments/model/comment-block.ts';
import type { CommentedSource } from '#src/features/comments/model/commented-source.ts';
import type { SourceText } from '#src/features/sources/model/source-text.ts';

/**
 * An empty line below a comment, read from its end on.
 */
export const STANDS_APART = /^[\t ]*\r?\n[\t ]*(?:\r?\n|(?![\s\S]))/u;

/**
 * The directives that may stand before the description of a file: its guard, its includes, and the condition round
 * includes that the C++, which reads a shader too, passes over.
 */
const PREAMBLE = /^#\s*(?:include|pragma|ifndef\s+__cplusplus|endif)\b/u;

/**
 * The offset of the first thing a file declares or runs, past its includes.
 */
const firstCodeAt = ({ code, directives }: SourceText) => {
  const defining = Array.findFirst(directives, ({ text }) => {
    return !PREAMBLE.test(text);
  });

  return pipe(
    [Array.head(code), defining],
    Array.getSomes,
    Array.map(({ start }) => {
      return start;
    }),
    Array.reduce(Infinity, Number.min),
  );
};

/**
 * The comment that describes a file, in whichever form: its first
 * comment, above everything it declares, with an empty line below it.
 */
export const headDescription = ({ blocks, source }: CommentedSource): Option.Option<CommentBlock> => {
  return pipe(
    Array.head(blocks),
    Option.filter(({ start }) => {
      return start < firstCodeAt(source);
    }),
    Option.filter(({ end }) => {
      return STANDS_APART.test(String.slice(source.text, end));
    }),
  );
};

/**
 * The comment in slashes that describes a file, which a block should.
 */
export const fileDescription = (commented: CommentedSource): Option.Option<CommentBlock> => {
  return Option.filter(headDescription(commented), ({ form }) => {
    return form === 'slashes';
  });
};
