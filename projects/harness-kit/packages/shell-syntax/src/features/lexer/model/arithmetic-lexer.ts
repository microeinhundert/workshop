import { Array, Number, Option, pipe, Predicate, String } from 'effect';

import { advance, collectUntilNone, isAt, isAtEnd, type Lexer, moveTo, position, spanFrom } from '#src/features/lexer/model/lexer.ts';
import type { Arithmetic, ArithmeticPart, CommandSubstitution, Parameter } from '#src/features/syntax/model/syntax-tree.ts';
import { Literal } from '#src/features/syntax/model/word-parts.ts';

/**
 * Where an arithmetic expression ends, an offset of the lexer's own text, and where the lexer resumes after it (past
 * the closing parentheses).
 */
interface ArithmeticRange {
  readonly end: number;
  readonly resume: number;
}

/**
 * Reads the expansion or substitution at the cursor (`lexExpansion`, passed in, since it reads a nested arithmetic
 * expansion with these functions), or nothing when the cursor is at none.
 */
export type ExpansionReader = (lexer: Lexer) => Option.Option<Arithmetic | CommandSubstitution | Parameter>;

/**
 * Text of an arithmetic expression up to its next expansion or substitution.
 */
const ARITHMETIC_TEXT = /^[^$`]+/u;

/**
 * The text of an arithmetic expression at the cursor, up to its next expansion or substitution or `end`, consumed.
 */
const arithmeticText = (lexer: Lexer, end: number) => {
  const start = position(lexer);

  const text = pipe(
    lexer.source,
    String.slice(start, end),
    String.match(ARITHMETIC_TEXT),
    Option.match({
      onNone: () => {
        return pipe(lexer.source, String.slice(start, start + 1));
      },
      onSome: (match) => {
        return match[0];
      },
    }),
  );

  advance(lexer, text.length);

  return Literal.make({
    span: spanFrom(lexer, start),
    text,
  });
};

/**
 * The parts an expansion or substitution at the cursor adds to an arithmetic expression: itself, or the parts of a
 * nested arithmetic expansion; a `$` or backtick that starts none is text.
 */
const arithmeticExpansion = (lexer: Lexer, end: number, readExpansion: ExpansionReader): readonly ArithmeticPart[] => {
  return Option.match(readExpansion(lexer), {
    onNone: () => {
      return [arithmeticText(lexer, end)];
    },
    onSome: (expansion) => {
      if (Predicate.isTagged(expansion, 'Arithmetic')) {
        return expansion.parts;
      }

      return [expansion];
    },
  });
};

/**
 * The next parts of an arithmetic expression that ends at `end`, an offset of the lexer's own text: those of an
 * expansion or substitution at the cursor, or the text up to the next one; nothing at the end.
 */
const nextArithmeticParts = (lexer: Lexer, end: number, readExpansion: ExpansionReader): Option.Option<readonly ArithmeticPart[]> => {
  if (position(lexer) >= end || isAtEnd(lexer)) {
    return Option.none();
  }

  if (isAt(lexer, '$') || isAt(lexer, '`')) {
    return Option.some(arithmeticExpansion(lexer, end, readExpansion));
  }

  return Option.some([arithmeticText(lexer, end)]);
};

/**
 * Reads an arithmetic expression from the cursor to its `end` into its parts, the expansions and substitutions
 * `readExpansion` reads among them, and leaves the cursor at `resume`, or past it where a substitution read on.
 */
export const lexArithmeticParts = (lexer: Lexer, { end, resume }: ArithmeticRange, readExpansion: ExpansionReader) => {
  const parts = Array.flatten(
    collectUntilNone(() => {
      return nextArithmeticParts(lexer, end, readExpansion);
    }),
  );

  moveTo(lexer, Number.max(resume, position(lexer)));

  return parts;
};
