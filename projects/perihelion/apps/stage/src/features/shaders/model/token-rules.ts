import { Array, Function, Match, Option, pipe, String } from 'effect';

import type { ShaderFault } from '#src/features/shaders/model/shader-finding.ts';
import type { ShaderReading } from '#src/features/shaders/model/shader-reading.ts';
import { tokenAt, tokenBefore } from '#src/shared/model/source-text.ts';

/**
 * A number, as HLSL starts one.
 */
const NUMBER = /^\.?\d/u;

/**
 * A number in the style: whole, hexadecimal, a float with digits on both sides of its point, or one with an exponent,
 * whose point stands only before digits that count.
 */
const STYLED_NUMBER = /^(?:0x[\da-f]+|\d+|\d+\.\d+|\d+(?:\.\d*[1-9])?e-?\d+)$/u;

/**
 * A number as it is to be written.
 */
const styledNumber = (text: string) => {
  const small = String.toLowerCase(text);

  if (String.startsWith(small, '0x')) {
    return String.replace(small, /[lu]+$/u, '');
  }

  return pipe(small, String.replace(/[fhlu]+$/u, ''), String.replace('e+', 'e'), String.replace(/^\./u, '0.'), String.replace(/\.0*(?=e)/u, ''), String.replace(/\.$/u, '.0'));
};

/**
 * What stands after the `%` of a placeholder that a printed text fills in.
 */
const PLACEHOLDER = /^(?:\.\d+)?[dfsu]$/u;

/**
 * The numbers written in another form than the style's.
 */
export const oddNumbers = ({ source }: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(source.code, (token, index) => {
    const { kind, text } = token;
    const isPlaceholder = PLACEHOLDER.test(text) && tokenBefore(source, index).text === '%';
    const isNumber = kind === 'literal' && NUMBER.test(text);

    if (!isNumber || STYLED_NUMBER.test(text) || isPlaceholder) {
      return [];
    }

    return [
      {
        message: `\`${text}\`: write \`${styledNumber(text)}\`, a float with digits on both sides of its point or bare before an exponent, and no suffix.`,
        rule: 'literal',
        token,
      },
    ];
  });
};

/**
 * A type of numbers, single or in a vector or matrix.
 */
const NUMBER_TYPE = /^(?:bool|float|int|uint)(?:[1-4](?:x[1-4])?)?$/u;

/**
 * The casts written as C writes them; a struct filled with zeros, `(FStageJetFog)0`, has no other form.
 */
export const numberCasts = ({ source }: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(source.code, (token, index) => {
    const { text } = tokenAt(source, index + 1);

    if (token.text !== '(' || !NUMBER_TYPE.test(text) || tokenAt(source, index + 2).text !== ')') {
      return [];
    }

    return [
      {
        message: `\`(${text})\` is C's cast: write \`${text}(…)\`.`,
        rule: 'cast',
        token,
      },
    ];
  });
};

/**
 * The steps, `++` and `--`, written after what they step.
 */
export const lateSteps = ({ source }: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(source.code, (token, index) => {
    const before = tokenBefore(source, index);

    if (!Array.contains(['++', '--'], token.text) || !(before.kind === 'word' || before.text === ']')) {
      return [];
    }

    return [
      {
        message: `\`${token.text}\` after what it steps: write it before (\`${token.text}Index\`), as the C++ does.`,
        rule: 'increment',
        token,
      },
    ];
  });
};

/**
 * The types that hold less than a float, each with the size of its vector or matrix: HLSL's own and the names the
 * engine's shaders give them.
 */
const COARSE_TYPE = /^(?:MaterialFloat|fixed|half|min10float|min16float)((?:[1-4](?:x[1-4])?)?)$/u;

/**
 * What to write for a word the stage says another way, none for any other.
 */
const wordFault = (text: string): Option.Option<string> => {
  const coarse = pipe(
    String.match(text, COARSE_TYPE),
    Option.flatMap(Array.get(1)),
    Option.map((size) => {
      return `\`${text}\`: write \`float${size}\`: a \`half\` is a real 16-bit number on this Mac, too coarse for a place in the hall or a small divisor.`;
    }),
  );

  return Option.orElse(coarse, () => {
    return Option.liftPredicate('`Pow2`: write `Square`, which the C++ calls it too (`FMath::Square`).', () => {
      return text === 'Pow2';
    });
  });
};

/**
 * The words the stage says another way.
 */
export const otherWords = ({ source }: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(source.code, (token) => {
    return pipe(
      wordFault(token.text),
      Option.map((message): ShaderFault => {
        return {
          message,
          rule: 'word',
          token,
        };
      }),
      Option.toArray,
    );
  });
};

/**
 * The placeholders in a raw text, which clang-format reads as remainders and takes apart.
 */
const placeholders = ({ source }: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(source.code, (token, index) => {
    const { text } = tokenAt(source, index + 1);

    if (token.text !== '%' || !PLACEHOLDER.test(text)) {
      return [];
    }

    return [
      {
        message: `\`%${text}\` in HLSL that is laid out, which reads it as a remainder: hand the number to the expression as an input.`,
        rule: 'raw-text',
        token,
      },
    ];
  });
};

/**
 * What keeps clang-format from laying out a raw string of the C++: it does not say it holds HLSL, or is a text to be
 * printed.
 */
export const rawTexts = (reading: ShaderReading): readonly ShaderFault[] => {
  return Match.value(reading.text.kind).pipe(
    Match.when('raw', () => {
      return placeholders(reading);
    }),
    Match.when('unmarked', () => {
      return Array.map(Array.take(reading.source.code, 1), (token): ShaderFault => {
        return {
          message: 'this text is HLSL and does not say so, so no tool lays it out: open it with `R"hlsl(` and close it with `)hlsl"`.',
          rule: 'raw-text',
          token,
        };
      });
    }),
    Match.whenOr('file', 'string', Function.constant([])),
    Match.exhaustive,
  );
};
