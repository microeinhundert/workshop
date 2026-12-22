import { Array, Function, Match, Option, pipe, Result, String, Tuple } from 'effect';

/**
 * A piece of a source text as a compiler of its language takes it: a comment, or code, a character or a whole literal.
 */
interface Piece {
  readonly isComment: boolean;
  readonly text: string;
}

/**
 * A text cut into code and comments, each joined in order.
 */
export interface PlainCode {
  /**
   * The code, without the lines that hold none and with the line breaks inside a literal marked, so that a change of
   * one shows.
   */
  readonly code: string;
  /**
   * What the comments say, without white space, slashes and stars, which their layout is made of.
   */
  readonly said: string;
}

/**
 * The offset just past the first of some text from an offset on, or the end of the text where it is not there.
 */
const past = (text: string, closer: string, from: number) => {
  return pipe(
    String.indexOf(text, closer, from),
    Option.match({
      onNone: () => {
        return String.length(text);
      },
      onSome: (index) => {
        return index + String.length(closer);
      },
    }),
  );
};

/**
 * The offset of the end of the line at an offset, over the breaks a backslash before them takes back in C++ and HLSL.
 */
const lineEnd = (text: string, from: number, isSpliced: boolean): number => {
  const end = Option.getOrElse(String.indexOf(text, '\n', from), () => {
    return String.length(text);
  });

  const isContinued = pipe(text, String.slice(from, end), String.trimEnd, String.endsWith('\\'));

  if (!isSpliced || !isContinued || end === String.length(text)) {
    return end;
  }

  return lineEnd(text, end + 1, isSpliced);
};

/**
 * A string or character of a text: the text, its quote, and whether a backslash at the end of a line carries it over.
 */
interface Quoted {
  readonly isSpliced: boolean;
  readonly quote: string;
  readonly text: string;
}

/**
 * The offset past the quote that closes a string or character from an offset inside it on, none where the line ends
 * first. A backslash takes the character after it along, and in C++ and HLSL the line break.
 */
const pastQuote = (quoted: Quoted, from: number): Option.Option<number> => {
  const { isSpliced, quote, text } = quoted;
  const splice = isSpliced ? String.match(String.slice(text, from), /^\\[\t ]*\r?\n/u) : Option.none();

  if (Option.isSome(splice)) {
    return pastQuote(quoted, from + String.length(splice.value[0]));
  }

  return Match.value(String.slice(text, from, from + 1)).pipe(
    Match.whenOr('', '\r', '\n', Function.constant(Option.none<number>())),
    Match.when('\\', () => {
      if (/^\\\r?\n/u.test(String.slice(text, from))) {
        return Option.none<number>();
      }

      return pastQuote(quoted, from + 2);
    }),
    Match.when(quote, () => {
      return Option.some(from + 1);
    }),
    Match.orElse(() => {
      return pastQuote(quoted, from + 1);
    }),
  );
};

/**
 * The offset past the quote that closes a C# verbatim string from an offset inside it on: two quotes in a row are one
 * of its characters.
 */
const pastVerbatim = (text: string, from: number): number => {
  const end = past(text, '"', from);

  if (String.slice(text, end, end + 1) !== '"') {
    return end;
  }

  return pastVerbatim(text, end + 1);
};

/**
 * The offset past the C# directive that opens at an offset, a line of its own that holds no comment in stars; none
 * where none opens there. In C++ and HLSL a directive's line is read as any other.
 */
const pastCSharpDirective = (text: string, from: number): Option.Option<number> => {
  const opensLine = pipe(text, String.slice(0, from), String.split('\n'), Array.lastNonEmpty, String.trim, String.isEmpty);

  if (!opensLine || !pipe(text, String.slice(from), String.startsWith('#'))) {
    return Option.none();
  }

  return Option.some(lineEnd(text, from, false));
};

/**
 * The offset past the literal that opens at an offset, a string that may run over lines: a C++ raw string, or a C# raw
 * or verbatim one or a directive; none where none opens there.
 */
const pastBlockLiteral = (text: string, from: number, isCSharp: boolean): Option.Option<number> => {
  const rest = String.slice(text, from);

  if (!isCSharp) {
    return Option.map(String.match(rest, /^R"([^(\s\\)]*)\(/u), (match) => {
      return past(text, `)${match[1] ?? ''}"`, from + String.length(match[0]));
    });
  }

  return pipe(
    String.match(rest, /^(?:"{3,}|@")/u),
    Option.map(([opener]) => {
      const inside = from + String.length(opener);

      if (opener !== '@"') {
        return past(text, opener, inside);
      }

      return pastVerbatim(text, inside);
    }),
    Option.orElse(() => {
      return pastCSharpDirective(text, from);
    }),
  );
};

/**
 * The offset past the string or character that opens at an offset, none where none opens there.
 */
const pastLiteral = (text: string, from: number, isCSharp: boolean): Option.Option<number> => {
  return Option.orElse(pastBlockLiteral(text, from, isCSharp), () => {
    return pipe(
      String.charAt(text, from),
      Option.filter((character) => {
        return character === '"' || character === "'";
      }),
      Option.flatMap((quote) => {
        return pastQuote(
          {
            isSpliced: !isCSharp,
            quote,
            text,
          },
          from + 1,
        );
      }),
    );
  });
};

/**
 * The offset past the comment that opens at an offset, none where none opens there.
 */
const pastComment = (text: string, from: number, isCSharp: boolean): Option.Option<number> => {
  return Match.value(String.slice(text, from, from + 2)).pipe(
    Match.when('//', () => {
      return Option.some(lineEnd(text, from, !isCSharp));
    }),
    Match.when('/*', () => {
      return Option.some(past(text, '*/', from + 2));
    }),
    Match.orElse(Option.none<number>),
  );
};

/**
 * The piece of a text that starts at an offset.
 */
const pieceAt = (text: string, from: number, isCSharp: boolean): Piece => {
  const comment = pastComment(text, from, isCSharp);

  const end = pipe(
    comment,
    Option.orElse(() => {
      return pastLiteral(text, from, isCSharp);
    }),
    Option.getOrElse(() => {
      return from + 1;
    }),
  );

  return {
    isComment: Option.isSome(comment),
    text: String.slice(text, from, end),
  };
};

/**
 * A piece of code as it is compared: a literal with the line breaks inside it marked, and nothing of a comment.
 */
const codeIn = ({ isComment, text }: Piece) => {
  if (isComment) {
    return '';
  }

  if (String.length(text) === 1) {
    return text;
  }

  return String.replaceAll(text, '\n', '<break>');
};

/**
 * What a comment says, without the white space, slashes and stars of its layout, and in a C# doc comment without the
 * summary tags, which a block has no use for.
 */
const saidIn = (comment: string, isCSharp: boolean) => {
  const isTagged = isCSharp && String.startsWith(comment, '///');
  const said = isTagged ? String.replaceAll(comment, /<\/?summary>/gu, '') : comment;

  return String.replaceAll(said, /[\s/*]/gu, '');
};

/**
 * Cuts a C++, C# or HLSL text into its code and its comments, by a reading of its own, one character or literal after
 * the other: what a test holds the fixer to, which must not be told by the scanner under test which text is code.
 */
export const plainCode = (file: string, text: string): PlainCode => {
  const isCSharp = String.endsWith(file, '.cs');

  const pieces = Array.unfold(0, (from) => {
    if (from >= String.length(text)) {
      return Option.none();
    }

    const piece = pieceAt(text, from, isCSharp);

    return Option.some(Tuple.make(piece, from + String.length(piece.text)));
  });

  const lines = pipe(pieces, Array.map(codeIn), Array.join(''), String.split('\n'));

  return {
    code: pipe(
      Array.filterMap(lines, (line) => {
        return Result.liftPredicate(String.trimEnd(line), String.isNonEmpty, Function.constVoid);
      }),
      Array.join('\n'),
    ),
    said: pipe(
      pieces,
      Array.filterMap(({ isComment, text: comment }) => {
        if (!isComment) {
          return Result.failVoid;
        }

        return Result.succeed(saidIn(comment, isCSharp));
      }),
      Array.join(''),
    ),
  };
};
