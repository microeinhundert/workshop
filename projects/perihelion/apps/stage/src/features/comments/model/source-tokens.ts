import { Array, Function, Option, pipe, Predicate, Record, String, Tuple } from 'effect';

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
 * The tokens of the three languages, a named group per kind: comments before the operators they start with, raw and
 * verbatim strings before plain ones, and a string's prefix before the word it would read as. A comment or raw string
 * left open runs to the end of the file, as a compiler reads it. A directive takes its continued lines with it, and a
 * comment after it.
 */
const TOKEN_PATTERN =
  /(?<lineComment>\/\/(?:\\\n|[^\n])*)|(?<blockComment>\/\*[\s\S]*?(?:\*\/|(?![\s\S])))|(?<directive>(?<=^[ \t]*)#(?:\\\n|[^\n])*)|(?<literal>(?:u8|[LuU])?R"(?<delimiter>[^\s()\\]{0,16})\([\s\S]*?(?:\)\k<delimiter>"|(?![\s\S]))|@\$?"(?:""|[^"])*"|(?:u8|[LuU])?"(?:\\[\s\S]|[^"\\\n])*"|(?:u8|[LuU])?'(?:\\[\s\S]|[^'\\\n])*'|\.?\d(?:[eEpP][+-]|'?[\w.])*)|(?<word>[\p{L}_$][\p{L}\p{N}_$]*)|(?<punctuation>::|->|=>|<=|>=|==|!=|&&|\|\||\+\+|--|[+\-*/%&|^]=|[^\s])|(?<newline>\n)/gmu;

/**
 * Where the reading of a file stands: the line, counted from 1, and the offset it starts at.
 */
interface Place {
  readonly line: number;
  readonly lineStart: number;
}

/**
 * The kinds of a token, each the name of its group in {@link TOKEN_PATTERN}.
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
 * The kind of a match of {@link TOKEN_PATTERN}, none for a line break.
 */
const kindOf = (match: RegExpMatchArray) => {
  const groups = match.groups ?? {};

  return Array.findFirst(TOKEN_KINDS, (kind) => {
    return Option.exists(Record.get(groups, kind), Predicate.isNotUndefined);
  });
};

/**
 * The tokens of a C++, C# or HLSL text in their order, comments and directives included.
 */
export const tokensIn = (text: string): readonly SourceToken[] => {
  const start: Place = {
    line: 1,
    lineStart: 0,
  };

  const matches = pipe(text, String.matchAll(TOKEN_PATTERN), Array.fromIterable);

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
