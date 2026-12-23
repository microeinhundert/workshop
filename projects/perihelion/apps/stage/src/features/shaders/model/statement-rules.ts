import { Array, Function, Match, Option, pipe } from 'effect';

import type { ShaderFault } from '#src/features/shaders/model/shader-finding.ts';
import { afterGroup, firstBeside, type ShaderReading } from '#src/features/shaders/model/shader-reading.ts';
import { type SourceText, tokenAt, tokenBefore, tokensBetween } from '#src/shared/model/source-text.ts';

/**
 * The index a body is expected at where the token at an index opens one: past the condition, or right after the word;
 * none for any other token.
 */
export const bodyStart = (source: SourceText, index: number): Option.Option<number> => {
  return Match.value(tokenAt(source, index).text).pipe(
    Match.whenOr('do', 'else', () => {
      return Option.some(index + 1);
    }),
    Match.whenOr('for', 'if', 'switch', 'while', () => {
      return Option.some(afterGroup(source, index + 1));
    }),
    Match.orElse(Option.none<number>),
  );
};

/**
 * Whether a word needs no brace where its body is expected: an `else` goes on with an `if`, and a `while` that closes a
 * `do` has no body.
 */
const goesOn = (source: SourceText, index: number, start: number) => {
  const { text } = tokenAt(source, start);

  return Match.value(tokenAt(source, index).text).pipe(
    Match.when('else', () => {
      return text === 'if';
    }),
    Match.when('while', () => {
      return text === ';' && tokenBefore(source, index).text === '}';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The bodies without braces.
 */
export const bracelessBodies = ({ source }: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(source.code, (token, index) => {
    return pipe(
      bodyStart(source, index),
      Option.filter((start) => {
        return tokenAt(source, start).text !== '{' && !goesOn(source, index, start);
      }),
      Option.map((): ShaderFault => {
        return {
          message: `the body of this \`${token.text}\` has no braces: write them, each on a line of its own.`,
          rule: 'braces',
          token,
        };
      }),
      Option.toArray,
    );
  });
};

/**
 * The conditionals that hold another in one of their two values.
 */
export const nestedConditionals = (reading: ShaderReading): readonly ShaderFault[] => {
  const { source } = reading;

  return Array.flatMap(source.code, (token, index) => {
    if (token.text !== '?') {
      return [];
    }

    const values = tokensBetween(source, index + 1, firstBeside(reading, index, [',', ';']));

    const isOuter = Array.some(values, ({ text }) => {
      return text === '?';
    });

    if (!isOuter) {
      return [];
    }

    return [
      {
        message: 'a conditional inside another: give the inner one a name first, or write an `if`.',
        rule: 'nested-conditional',
        token,
      },
    ];
  });
};

/**
 * The variables declared together with another, which the C++'s lint reports as well.
 */
export const sharedDeclarations = (reading: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(reading.names, ({ index, role, token }) => {
    const end = firstBeside(reading, index, [',', ';', '{']);

    if (!Array.contains(['constant', 'field', 'local'], role) || tokenAt(reading.source, end).text !== ',') {
      return [];
    }

    return [
      {
        message: `\`${token.text}\` is declared together with another: give each a declaration of its own.`,
        rule: 'one-declaration',
        token,
      },
    ];
  });
};
