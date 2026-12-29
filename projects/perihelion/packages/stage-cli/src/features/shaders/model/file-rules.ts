import { Array, Boolean, HashSet, Number, Option, Order, pipe, String } from 'effect';

import type { ShaderFault } from '#src/features/shaders/model/shader-finding.ts';
import type { DeclaredName } from '#src/features/shaders/model/shader-names.ts';
import { definedName, type ShaderReading, type ShaderSet } from '#src/features/shaders/model/shader-reading.ts';
import type { SourceToken } from '#src/features/sources/model/source-tokens.ts';

/**
 * The guard of a shader others include.
 */
const GUARD = /^#\s*pragma\s+once\b/u;

/**
 * The directives above the description of a file: its guard, its includes, and the
 * condition round includes that the C++, which reads the shader too, passes over.
 */
const PREAMBLE = /^#\s*(?:pragma\s+once|include|ifndef\s+__cplusplus|endif)\b/u;

/**
 * Tokens in the order they are written in.
 */
const BY_START = Order.mapInput(Number.Order, ({ start }: SourceToken) => {
  return start;
});

/**
 * The first thing a shader holds below its guard and its includes: a comment, a directive or a word of its code.
 */
const firstBelow = ({ source }: ShaderReading): Option.Option<SourceToken> => {
  const own = Array.findFirst(source.directives, ({ text }) => {
    return !PREAMBLE.test(text);
  });

  return pipe([Array.head(source.comments), Array.head(source.code), own], Array.getSomes, Array.sort(BY_START), Array.head);
};

/**
 * What is wrong with a shader's guard: missing at the head of one
 * others include, or standing in one that is compiled itself.
 */
export const misplacedGuard = ({ isIncluded, source }: ShaderReading): readonly ShaderFault[] => {
  if (isIncluded) {
    const first = pipe([...source.directives, ...source.comments, ...source.code], Array.sort(BY_START), Array.take(1));

    return Array.flatMap(first, (token) => {
      if (GUARD.test(token.text)) {
        return [];
      }

      return [
        {
          message: 'the file does not open with `#pragma once`: a material and several shaders may include it at once.',
          rule: 'guard',
          token,
        },
      ];
    });
  }

  return Array.flatMap(source.directives, (token) => {
    if (!GUARD.test(token.text)) {
      return [];
    }

    return [
      {
        message: 'a `.usf` is compiled and never included, so it needs no `#pragma once`: remove it.',
        rule: 'guard',
        token,
      },
    ];
  });
};

/**
 * An empty line below a comment, read from its end on.
 */
const EMPTY_LINE_BELOW = /^[\t ]*\r?\n[\t ]*\r?\n/u;

/**
 * A shader that does not say what it holds: whose first thing below its includes is no doc comment that stands apart.
 */
export const missingDescription = (reading: ShaderReading): readonly ShaderFault[] => {
  return pipe(
    firstBelow(reading),
    Option.filter(({ end, text }) => {
      return !String.startsWith(text, '/**') || !EMPTY_LINE_BELOW.test(String.slice(reading.source.text, end));
    }),
    Option.map((token): ShaderFault => {
      return {
        message: 'the file does not say what it holds: describe it in a block, `/**`, ` * …` and ` */`, below its includes, with an empty line below it.',
        rule: 'description',
        token,
      };
    }),
    Option.toArray,
  );
};

/**
 * A constant written as a macro, none for a macro that takes arguments or that a condition reads.
 */
const macroConstant = ({ conditions }: ShaderSet) => {
  return (token: SourceToken): Option.Option<ShaderFault> => {
    const name = definedName(token);

    const fault: ShaderFault = {
      message: `\`${name}\` is a constant no \`#if\` reads: write it as a \`static const\`, which has a type, \`${pipe(name, String.toLowerCase, String.snakeToPascal)}\`.`,
      rule: 'constant',
      token,
    };

    return Option.liftPredicate(fault, () => {
      return /^#\s*define\s+\w+(?!\w|\()/u.test(token.text) && !HashSet.has(conditions, name);
    });
  };
};

/**
 * The first word of a buffer's type. A buffer can be no constant, and the pass that binds it sets it.
 */
const BUFFER = /^(?:RW)?(?:StructuredBuffer|ByteAddressBuffer|Buffer)$/u;

/**
 * A constant that is not declared as one.
 */
const looseConstant = ({ qualifiers, role, token, type }: DeclaredName): Option.Option<ShaderFault> => {
  if (BUFFER.test(type)) {
    return Option.none();
  }

  const isLoose = pipe(
    ['static', 'const'],
    Array.every((word) => {
      return Array.some(qualifiers, ({ text }) => {
        return text === word;
      });
    }),
    Boolean.not,
  );

  const fault: ShaderFault = {
    message: `\`${token.text}\` is a shader parameter as it stands, which nothing sets: write \`static const\` before it.`,
    rule: 'constant',
    token,
  };

  return Option.liftPredicate(fault, () => {
    return role === 'constant' && isLoose;
  });
};

/**
 * The constants of a shader that are not written as such: as macros, or
 * as parameters of the shader, which only the pass of a `.usf` sets.
 */
export const oddConstants = ({ isIncluded, names, source }: ShaderReading, set: ShaderSet): readonly ShaderFault[] => {
  const macros = Array.map(source.directives, macroConstant(set));

  if (!isIncluded) {
    return Array.getSomes(macros);
  }

  return Array.getSomes([...macros, ...Array.map(names, looseConstant)]);
};
