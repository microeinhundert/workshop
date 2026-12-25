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
 * The offset of the end of the line at an offset, over the breaks a backslash before them takes back.
 */
const lineEnd = (text: string, from: number): number => {
  const end = Option.getOrElse(String.indexOf(text, '\n', from), () => {
    return String.length(text);
  });

  const isContinued = pipe(text, String.slice(from, end), String.trimEnd, String.endsWith('\\'));

  if (!isContinued || end === String.length(text)) {
    return end;
  }

  return lineEnd(text, end + 1);
};

/**
 * The offset past the quote that closes a string or character from an offset inside it on, none where the line ends
 * first. A backslash takes the character or the line break after it along.
 */
const pastQuote = (text: string, quote: string, from: number): Option.Option<number> => {
  const splice = String.match(String.slice(text, from), /^\\[\t ]*\r?\n/u);

  if (Option.isSome(splice)) {
    return pastQuote(text, quote, from + String.length(splice.value[0]));
  }

  return Match.value(String.slice(text, from, from + 1)).pipe(
    Match.whenOr('', '\r', '\n', Function.constant(Option.none<number>())),
    Match.when('\\', () => {
      return pastQuote(text, quote, from + 2);
    }),
    Match.when(quote, () => {
      return Option.some(from + 1);
    }),
    Match.orElse(() => {
      return pastQuote(text, quote, from + 1);
    }),
  );
};

/**
 * The offset past the raw string that opens at an offset, none where none opens there.
 */
const pastRawString = (text: string, from: number): Option.Option<number> => {
  return pipe(
    text,
    String.slice(from),
    String.match(/^R"([^(\s\\)]*)\(/u),
    Option.map((match) => {
      return past(text, `)${match[1] ?? ''}"`, from + String.length(match[0]));
    }),
  );
};

/**
 * The offset past the string or character that opens at an offset, none where none opens there.
 */
const pastLiteral = (text: string, from: number): Option.Option<number> => {
  return Option.orElse(pastRawString(text, from), () => {
    return pipe(
      String.charAt(text, from),
      Option.filter((character) => {
        return character === '"' || character === "'";
      }),
      Option.flatMap((quote) => {
        return pastQuote(text, quote, from + 1);
      }),
    );
  });
};

/**
 * The offset past the comment that opens at an offset, none where none opens there.
 */
const pastComment = (text: string, from: number): Option.Option<number> => {
  return Match.value(String.slice(text, from, from + 2)).pipe(
    Match.when('//', () => {
      return Option.some(lineEnd(text, from));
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
const pieceAt = (text: string, from: number): Piece => {
  const comment = pastComment(text, from);

  const end = pipe(
    comment,
    Option.orElse(() => {
      return pastLiteral(text, from);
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
 * Cuts a C++ or HLSL text into its code and its comments, by a reading of its own, one character or literal after the
 * other: what a test holds the fixer to, which must not be told by the scanner under test which text is code.
 */
export const plainCode = (text: string): PlainCode => {
  const pieces = Array.unfold(0, (from) => {
    if (from >= String.length(text)) {
      return Option.none();
    }

    const piece = pieceAt(text, from);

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

        return Result.succeed(String.replaceAll(comment, /[\s/*]/gu, ''));
      }),
      Array.join(''),
    ),
  };
};
