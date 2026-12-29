import { Array, Function, HashMap, HashSet, Match, Number, Option, pipe, Predicate, String, Tuple } from 'effect';

import { languageOf, type SourceLanguage } from '#src/features/sources/model/source-language.ts';
import { type SourceToken, tokensIn } from '#src/features/sources/model/source-tokens.ts';
import { templateAngles } from '#src/features/sources/model/template-angles.ts';

/**
 * A token of the code itself, with the comments that stand between it and the code or directive before it.
 */
export interface CodeToken extends SourceToken {
  readonly leading: readonly SourceToken[];
}

/**
 * A source file read into its tokens.
 */
export interface SourceText {
  /**
   * The index in `code` of the `>` that closes the template argument list a `<` at an index opens.
   */
  readonly angles: HashMap.HashMap<number, number>;
  /**
   * The index in `code` of the bracket that closes the one at an index, for round, square and curly brackets.
   */
  readonly closes: HashMap.HashMap<number, number>;
  readonly code: readonly CodeToken[];
  readonly comments: readonly SourceToken[];
  readonly directives: readonly CodeToken[];
  /**
   * Whether the file implements what a header declares, a `.cpp`.
   */
  readonly isImplementation: boolean;
  readonly language: SourceLanguage;
  /**
   * The line break the file ends its first line with.
   */
  readonly lineBreak: string;
  readonly lines: readonly string[];
  readonly text: string;
}

/**
 * What stands past the last token of a file.
 */
const END: CodeToken = {
  column: 0,
  end: Infinity,
  kind: 'punctuation',
  leading: [],
  line: Infinity,
  start: Infinity,
  text: '',
};

/**
 * The token of the code at an index, {@link END} past the last one.
 */
export const tokenAt = (source: SourceText, index: number): CodeToken => {
  return Option.getOrElse(Array.get(source.code, index), Function.constant(END));
};

/**
 * The token of the code before an index, the last one where the index is past the end.
 */
export const tokenBefore = (source: SourceText, index: number): CodeToken => {
  return tokenAt(source, Number.min(index, Array.length(source.code)) - 1);
};

/**
 * The tokens between two indexes.
 */
export const tokensBetween = (source: SourceText, from: number, to: number): readonly CodeToken[] => {
  return Array.unfold(from, (index) => {
    return Option.liftPredicate(Tuple.make(tokenAt(source, index), index + 1), () => {
      return index < to;
    });
  });
};

/**
 * Whether a token is a comment.
 */
const isComment = ({ kind }: SourceToken) => {
  return kind === 'blockComment' || kind === 'lineComment';
};

/**
 * Whether a token is a preprocessor directive.
 */
const isDirective = ({ kind }: SourceToken) => {
  return kind === 'directive';
};

/**
 * The tokens that are no comment, each with the comments before it.
 */
const withLeadingComments = (tokens: readonly SourceToken[]): readonly CodeToken[] => {
  const none: readonly SourceToken[] = [];

  const [, read] = Array.mapAccum(tokens, none, (leading, token) => {
    if (isComment(token)) {
      return Tuple.make(Array.append(leading, token), Option.none<CodeToken>());
    }

    return Tuple.make(
      none,
      Option.some<CodeToken>({
        ...token,
        leading,
      }),
    );
  });

  return Array.getSomes(read);
};

/**
 * The brackets open at a place of the code, the innermost first.
 */
interface OpenBracket {
  readonly closer: string;
  readonly index: number;
  readonly outer: Option.Option<OpenBracket>;
}

/**
 * The bracket that closes an opening one, none for any other token.
 */
const closerOf = (text: string) => {
  return Match.value(text).pipe(Match.when('(', Function.constant(Option.some(')'))), Match.when('[', Function.constant(Option.some(']'))), Match.when('{', Function.constant(Option.some('}'))), Match.orElse(Option.none<string>));
};

/**
 * Pairs each opening bracket of the code with the one that closes it. A closing bracket that does not close the
 * innermost open one, as where the branches of an `#if` each open the same block, pairs with nothing.
 */
const bracketPairs = (code: readonly CodeToken[]) => {
  const [, pairs] = Array.mapAccum(code, Option.none<OpenBracket>(), (open, { text }, index) => {
    const closer = closerOf(text);

    if (Option.isSome(closer)) {
      return Tuple.make(
        Option.some<OpenBracket>({
          closer: closer.value,
          index,
          outer: open,
        }),
        Option.none<readonly [number, number]>(),
      );
    }

    return Option.match(
      Option.filter(open, (bracket) => {
        return bracket.closer === text;
      }),
      {
        onNone: () => {
          return Tuple.make(open, Option.none<readonly [number, number]>());
        },
        onSome: (bracket) => {
          return Tuple.make(bracket.outer, Option.some(Tuple.make(bracket.index, index)));
        },
      },
    );
  });

  return HashMap.fromIterable(Array.getSomes(pairs));
};

/**
 * A line break of either kind, which a line does not end with.
 */
export const LINE_BREAK = /\r?\n/u;

/**
 * Reads a file's text into its tokens, in the language of its ending (C++ where the ending names none).
 */
export const sourceOf = (file: string, text: string): SourceText => {
  const language = Option.getOrElse(languageOf(file), Function.constant<SourceLanguage>('cpp'));
  const tokens = tokensIn(text, language);
  const read = withLeadingComments(tokens);
  const code = Array.filter(read, Predicate.not(isDirective));

  return {
    angles: templateAngles(code),
    closes: bracketPairs(code),
    code,
    comments: Array.filter(tokens, isComment),
    directives: Array.filter(read, isDirective),
    isImplementation: String.endsWith(file, '.cpp'),
    language,
    lineBreak: pipe(
      String.match(text, LINE_BREAK),
      Option.match({
        onNone: Function.constant('\n'),
        onSome: ([found]) => {
          return found;
        },
      }),
    ),
    lines: String.split(text, LINE_BREAK),
    text,
  };
};

/**
 * The index of the bracket that the one at an index closes, none where it closes none.
 */
export const openerOf = ({ closes }: SourceText, index: number): Option.Option<number> => {
  return pipe(
    HashMap.findFirst(closes, (close) => {
      return close === index;
    }),
    Option.map(Tuple.get(0)),
  );
};

/**
 * The first bracket of the code that opens and is not closed, or closes and
 * was not opened: past it, the brackets no longer say what lies in what.
 */
export const unpairedBracket = ({ closes, code }: SourceText): Option.Option<CodeToken> => {
  const closed = HashSet.fromIterable(HashMap.values(closes));

  return Array.findFirst(code, ({ text }, index) => {
    if (Option.isSome(closerOf(text))) {
      return !HashMap.has(closes, index);
    }

    return Array.contains([')', ']', '}'], text) && !HashSet.has(closed, index);
  });
};
