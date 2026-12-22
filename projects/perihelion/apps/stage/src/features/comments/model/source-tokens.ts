import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe, Predicate, Record, String, Tuple } from 'effect';

import type { SourceLanguage } from '#src/features/comments/model/source-language.ts';

/**
 * What a token of a source file is: a comment of either form, a preprocessor directive (a whole logical line), a word
 * (a keyword or a name), a literal (a string, a character or a number) or one operator or bracket.
 */
type TokenKind = 'blockComment' | 'directive' | 'lineComment' | 'literal' | 'punctuation' | 'word';

/**
 * A token of a C++, C# or HLSL file, with where it stands.
 */
export interface SourceToken {
  /**
   * How many characters stand before it on its line, a tab counted as one.
   */
  readonly column: number;
  /**
   * The offset just past its last character.
   */
  readonly end: number;
  readonly kind: TokenKind;
  /**
   * The line it starts on, counted from 1.
   */
  readonly line: number;
  /**
   * The offset of its first character.
   */
  readonly start: number;
  readonly text: string;
}

/**
 * The tokens of C++ and HLSL, a named group per kind: comments before the operators they start with, raw strings before
 * plain ones, and a string's prefix before the word it would read as. A comment or raw string left open runs to the end
 * of the file, as a compiler reads it. A backslash at the end of a line, white space behind it or not, carries a line
 * comment, a string and a directive over the next one, and a directive takes a comment or a raw string that starts on
 * its lines with it.
 */
const CPP_TOKENS =
  /(?<lineComment>\/\/(?:\\[\t ]*\r?\n|[^\r\n]|\r(?!\n))*)|(?<blockComment>\/\*[\s\S]*?(?:\*\/|(?![\s\S])))|(?<directive>(?<=^[\t ]*)#(?:\\[\t ]*\r?\n|\/\/(?:\\[\t ]*\r?\n|[^\r\n]|\r(?!\n))*|R"(?<definedDelimiter>[^\s()\\]{0,16})\([\s\S]*?(?:\)\k<definedDelimiter>"|(?![\s\S]))|"(?:\\.|[^"\\\r\n])*"|\/\*[\s\S]*?(?:\*\/|(?![\s\S]))|[^\r\n]|\r(?!\n))*)|(?<literal>(?:u8|[LuU])?R"(?<delimiter>[^\s()\\]{0,16})\([\s\S]*?(?:\)\k<delimiter>"|(?![\s\S]))|(?:u8|[LuU])?"(?:\\(?:[\t ]*\r?\n|[\s\S])|[^"\\\n])*"|(?:u8|[LuU])?'(?:\\(?:[\t ]*\r?\n|[\s\S])|[^'\\\n])*'|\.?\d(?:[eEpP][+-]|'?[\w.])*)|(?<word>[\p{L}_$][\p{L}\p{N}_$]*)|(?<punctuation>::|->|=>|<=|>=|==|!=|&&|\|\||\+\+|--|[+\-*/%&|^]=|[^\s])|(?<newline>\n)/gmu;

/**
 * The tokens of C#, in the groups of {@link CPP_TOKENS}. No backslash carries a line over; a raw string opens with
 * three quotes or more and closes with as many, a verbatim one doubles its quotes, and an interpolated one may hold a
 * string of its own in braces.
 */
const CSHARP_TOKENS =
  /(?<lineComment>\/\/(?:[^\r\n]|\r(?!\n))*)|(?<blockComment>\/\*[\s\S]*?(?:\*\/|(?![\s\S])))|(?<directive>(?<=^[\t ]*)#(?:[^\r\n]|\r(?!\n))*)|(?<literal>\$*(?<quotes>"{3,})[\s\S]*?(?:\k<quotes>|(?![\s\S]))|(?:@\$?|\$@)"(?:""|[^"])*(?:"|(?![\s\S]))|\$"(?:\\[^\r\n]|\{\{|\{(?!\{)(?:"(?:\\.|[^"\\\n])*"|[^"{}\n])*\}|[^"\\{\n])*"|"(?:\\[^\r\n]|[^"\\\n])*"|'(?:\\[^\r\n]|[^'\\\n])*'|\.?\d(?:[eE][+-]|[\w.])*)|(?<word>[\p{L}_$][\p{L}\p{N}_$]*)|(?<punctuation>::|->|=>|<=|>=|==|!=|&&|\|\||\+\+|--|[+\-*/%&|^]=|[^\s])|(?<newline>\n)/gmu;

/**
 * The tokens of each language.
 */
const TOKEN_PATTERNS = LookupTable.make<SourceLanguage, RegExp>({
  cpp: CPP_TOKENS,
  csharp: CSHARP_TOKENS,
  hlsl: CPP_TOKENS,
});

/**
 * Where the reading of a file stands: the line, counted from 1, and the offset it starts at.
 */
interface Place {
  readonly line: number;
  readonly lineStart: number;
}

/**
 * The kinds of a token, each the name of its group in {@link CPP_TOKENS}.
 */
const TOKEN_KINDS: readonly TokenKind[] = ['word', 'punctuation', 'literal', 'lineComment', 'blockComment', 'directive'];

/**
 * The place after a token's text: on the same line, or on the line its last line break opens.
 */
const placeAfter = (place: Place, text: string, start: number): Place => {
  return Option.match(String.lastIndexOf(text, '\n'), {
    onNone: Function.constant(place),
    onSome: (last) => {
      return {
        line: place.line + Array.length(String.split(text, '\n')) - 1,
        lineStart: start + last + 1,
      };
    },
  });
};

/**
 * The kind of a match of {@link CPP_TOKENS} or {@link CSHARP_TOKENS}, none for a line break.
 */
const kindOf = (match: RegExpMatchArray) => {
  const groups = match.groups ?? {};

  return Array.findFirst(TOKEN_KINDS, (kind) => {
    return Option.exists(Record.get(groups, kind), Predicate.isNotUndefined);
  });
};

/**
 * The tokens of a text in their order, as its language reads it, comments and directives included.
 */
export const tokensIn = (text: string, language: SourceLanguage): readonly SourceToken[] => {
  const start: Place = {
    line: 1,
    lineStart: 0,
  };

  const matches = pipe(text, String.matchAll(TOKEN_PATTERNS.get(language)), Array.fromIterable);

  const [, found] = Array.mapAccum(matches, start, (place, match) => {
    const [token] = match;
    const offset = match.index ?? 0;

    const read = Option.map(kindOf(match), (kind): SourceToken => {
      return {
        column: offset - place.lineStart,
        end: offset + String.length(token),
        kind,
        line: place.line,
        start: offset,
        text: token,
      };
    });

    return Tuple.make(placeAfter(place, token, offset), read);
  });

  return Array.getSomes(found);
};
