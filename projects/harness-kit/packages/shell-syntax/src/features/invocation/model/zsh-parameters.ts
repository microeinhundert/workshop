import { Array, Function, Match, Option, pipe, Predicate, Schema, String } from 'effect';

import type { DoubleQuotedPart, Parameter, WordPart } from '#src/features/syntax/model/syntax-tree.ts';
import { Escaped, Literal } from '#src/features/syntax/model/word-parts.ts';

/**
 * A part of a word, or of what stands in double quotes in it.
 */
export type AnyPart = DoubleQuotedPart | WordPart;

/**
 * What a shell takes for more of a parameter without braces right before it. zsh: a subscript (`$X[1]`) and a modifier
 * by its first letter (`$X:r`, `$X:gs/a/b/`). Either: a character beyond ASCII, which zsh reads into the name where it
 * is a letter (`$Xé`), and bash by its first byte alone, as the locale has it (`$X–`). Before any other character
 * (`$X:main`, `$X:8080`) the parameter ends in both.
 */
const CONTINUING = /^(?:\[|\P{ASCII}|:[gwf]*[aAcehlPqQrstu&FW])/u;

/**
 * A dollar sign that bash leaves as text and zsh reads: a parameter behind a sign (`$=X`, `$~X`, `$^X`, `$+X`) or with
 * a name beyond ASCII; and the arithmetic of `$[…]`, which both shells read and the lexer takes for text.
 */
const READ_DOLLAR = /\$(?:[=~^[]|\+?(?:\w|\P{ASCII}))/u;

/**
 * Whether a part is unquoted or double-quoted text.
 */
const isLiteral = Schema.is(Literal);

/**
 * Whether a part is what is left of a backslash before a newline, which joins the lines and leaves no text.
 */
const isLineJoin: Predicate.Predicate<AnyPart> = pipe(
  Schema.is(Escaped),
  Predicate.compose(({ text }: Escaped) => {
    return String.isEmpty(text);
  }),
);

/**
 * Whether zsh takes the text after a parameter for more of it, which braces around the parameter keep it from.
 */
const goesOn = ({ text }: Parameter, next: string) => {
  return !pipe(text, String.startsWith('${')) && CONTINUING.test(next);
};

/**
 * Whether zsh reads a part apart from bash before the given text, those inside double quotes aside: a parameter it
 * takes the text for more of, a dollar sign bash leaves as text, and a translated string (`$"…"`), whose dollar sign
 * zsh keeps.
 */
const isReadApart = (part: AnyPart, next: string) => {
  return Match.value(part).pipe(
    Match.tag('Parameter', (parameter) => {
      return goesOn(parameter, next);
    }),
    Match.tag('Literal', ({ text }) => {
      return READ_DOLLAR.test(String.concat(text, next));
    }),
    Match.tag('DoubleQuoted', ({ translated }) => {
      return translated;
    }),
    Match.tag('AnsiCQuoted', 'Arithmetic', 'ArrayValue', 'CommandSubstitution', 'Escaped', 'ProcessSubstitution', 'SingleQuoted', Function.constFalse),
    Match.exhaustive,
  );
};

/**
 * Each part that leaves a text, beside whether zsh reads it apart from bash where it stands (`isReadApart`).
 */
export const partsReadApart = (parts: readonly AnyPart[]): readonly (readonly [AnyPart, boolean])[] => {
  const joined = Array.filter(parts, Predicate.not(isLineJoin));

  return Array.map(joined, (part, index) => {
    const next = pipe(
      Array.get(joined, index + 1),
      Option.filter(isLiteral),
      Option.match({
        onNone: Function.constant(''),
        onSome: ({ text }) => {
          return text;
        },
      }),
    );

    return [part, isReadApart(part, next)];
  });
};

/**
 * Whether zsh expands parameters among some parts of a word that bash does not read, or reads otherwise, so that the
 * two hand the program different texts (`$X:r`, `"$X[1]"`, `$=X`).
 */
export const expandsApart = (parts: readonly AnyPart[]): boolean => {
  return Array.some(partsReadApart(parts), ([part, isApart]) => {
    if (Predicate.isTagged(part, 'DoubleQuoted')) {
      return isApart || expandsApart(part.parts);
    }

    return isApart;
  });
};
