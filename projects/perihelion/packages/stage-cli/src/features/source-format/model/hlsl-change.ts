import { Array, Function, Match, Option, pipe, String } from 'effect';

import { type HlslText, hlslTexts, lineIn } from '#src/features/sources/model/hlsl-texts.ts';
import { type SourceToken, tokensIn } from '#src/features/sources/model/source-tokens.ts';

/**
 * The first place where a file's HLSL says something else than it did.
 */
interface HlslChange {
  /**
   * What stood there, empty where the HLSL ended.
   */
  readonly from: string;
  /**
   * The line of the file it stood on, counted from 1.
   */
  readonly line: number;
  /**
   * What stands there instead, empty where the HLSL ends.
   */
  readonly to: string;
}

/**
 * What one token says, and the line it stands on.
 */
interface Saying {
  readonly line: number;
  readonly said: string;
}

/**
 * The head of a macro that takes arguments: only the missing space before
 * its bracket tells it from a constant whose value is in brackets.
 */
const MACRO_WITH_ARGUMENTS = /^#\s*define\s+\w+\(/u;

/**
 * White space of any length.
 */
const WHITE_SPACE = /\s+/gu;

/**
 * How the operators start that a compiler reads as one and this reader as two
 * tokens: the shifts, which are two angle brackets where they close or open template
 * arguments, the paste of two tokens in a macro and the dots of its arguments.
 */
const OPERATOR_OF_TWO = /^(?:<<|>>|##|\.\.)/u;

/**
 * The tokens of a text, each with what stands right behind it where the two are
 * one operator: only the missing white space tells `A >> B` from `A > > B`.
 */
const operatorsIn = (text: string): readonly SourceToken[] => {
  const tokens = tokensIn(text, 'hlsl');

  return Array.map(tokens, (token, index) => {
    return pipe(
      Array.get(tokens, index + 1),
      Option.filter(({ start }) => {
        return start === token.end;
      }),
      Option.map((next) => {
        return String.concat(token.text, next.text);
      }),
      Option.filter((joined) => {
        return OPERATOR_OF_TWO.test(joined);
      }),
      Option.match({
        onNone: Function.constant(token),
        onSome: (joined) => {
          return {
            ...token,
            text: joined,
          };
        },
      }),
    );
  });
};

/**
 * What a preprocessor directive says, whatever the white space between its words.
 */
const directiveSaying = (text: string) => {
  const mark = MACRO_WITH_ARGUMENTS.test(text) ? '#(' : '#';

  const words = Array.map(operatorsIn(String.slice(text, 1)), (word) => {
    return word.text;
  });

  return pipe([mark, ...words], Array.join(' '));
};

/**
 * What a token says apart from its layout: a comment by its words,
 * a directive by its own tokens, and any other as it is written.
 */
const sayingOf = ({ kind, text }: SourceToken) => {
  return Match.value(kind).pipe(
    Match.when('directive', () => {
      return directiveSaying(text);
    }),
    Match.when('lineComment', () => {
      return pipe(text, String.replace(/^\/\/\s*/u, '//'), String.replaceAll(WHITE_SPACE, ' '), String.trimEnd);
    }),
    Match.when('blockComment', () => {
      return String.replaceAll(text, WHITE_SPACE, ' ');
    }),
    Match.orElse(Function.constant(text)),
  );
};

/**
 * What an HLSL text says, token by token.
 */
const sayingsOf = (text: HlslText): readonly Saying[] => {
  return Array.map(operatorsIn(text.source.text), (token) => {
    return {
      line: lineIn(text, token),
      said: sayingOf(token),
    };
  });
};

/**
 * What a file's HLSL says, token by token, each text closed by an empty saying, so that none runs on into the next.
 */
const sayingsIn = (file: string, text: string): readonly Saying[] => {
  return Array.flatMap(hlslTexts(file, text), (held) => {
    const end: Saying = {
      line: held.line + Array.length(held.source.lines) - 1,
      said: '',
    };

    return [...sayingsOf(held), end];
  });
};

/**
 * What a saying says, empty past the last one.
 */
const saidAt = (sayings: readonly Saying[], index: number) => {
  return pipe(
    Array.get(sayings, index),
    Option.match({
      onNone: Function.constant(''),
      onSome: ({ said }) => {
        return said;
      },
    }),
  );
};

/**
 * The first token of a file's HLSL that another text of the file does not hold, or holds
 * beyond it: none where the two differ in white space alone. Whatever a tool that lays
 * HLSL out makes of it, this says whether a shader compiler reads the same program.
 */
export const hlslChange = (file: string, before: string, after: string): Option.Option<HlslChange> => {
  const held = sayingsIn(file, before);
  const left = sayingsIn(file, after);

  return Array.findFirst(held, ({ line, said }, index) => {
    const change: HlslChange = {
      from: said,
      line,
      to: saidAt(left, index),
    };

    return Option.liftPredicate(change, ({ from, to }) => {
      return from !== to;
    });
  });
};
