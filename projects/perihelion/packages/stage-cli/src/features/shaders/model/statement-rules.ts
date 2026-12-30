import { Array, Match, Option, pipe } from 'effect';

import type { ShaderFault } from '#src/features/shaders/model/shader-finding.ts';
import { afterGroup, firstBeside, type ShaderReading } from '#src/features/shaders/model/shader-reading.ts';
import { type SourceText, tokenAt, tokenBefore, tokensBetween } from '#src/features/sources/model/source-text.ts';

/**
 * The index a body is expected at where the token at an index opens one: past the condition, or right after the word;
 * none for any other token, an `else` too, which has a rule of its own.
 */
export const bodyStart = (source: SourceText, index: number): Option.Option<number> => {
  return Match.value(tokenAt(source, index).text).pipe(
    Match.when('do', () => {
      return Option.some(index + 1);
    }),
    Match.whenOr('for', 'if', 'switch', 'while', () => {
      return Option.some(afterGroup(source, index + 1));
    }),
    Match.orElse(Option.none<number>),
  );
};

/**
 * Whether the `while` at an index closes a `do`, and so has no body.
 */
const closesLoop = (source: SourceText, index: number, start: number) => {
  if (tokenAt(source, index).text !== 'while') {
    return false;
  }

  return tokenAt(source, start).text === ';' && tokenBefore(source, index).text === '}';
};

/**
 * The bodies without braces.
 */
export const bracelessBodies = ({ source }: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(source.code, (token, index) => {
    return pipe(
      bodyStart(source, index),
      Option.filter((start) => {
        return tokenAt(source, start).text !== '{' && !closesLoop(source, index, start);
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
 * Every `else`; the one of a directive (`#else`) is no token of the code.
 */
export const otherwises = ({ source }: ShaderReading): readonly ShaderFault[] => {
  return Array.flatMap(source.code, (token) => {
    if (token.text !== 'else') {
      return [];
    }

    return [
      {
        message: 'an `else`: a choice among named kinds is a `switch` over small functions, one of two values a `?:`, `lerp`, `min` or `max`, and an `if` that saves work or guards a step returns or stands alone.',
        rule: 'else',
        token,
      },
    ];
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
        message: 'a conditional inside another: give the inner one a name first, or write a `switch` over small functions.',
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
