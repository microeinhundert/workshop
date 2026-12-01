import { LookupTable } from '@studio/effect-kit';
import type { ArithmeticPart, DoubleQuotedPart, Word, WordPart } from '@studio/shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, String, Struct } from 'effect';

/**
 * A name in evaluated text, which arithmetic reads as a variable.
 */
const IDENTIFIER = /[A-Za-z_]\w*/gu;

/**
 * What a command line evaluates: `texts` and the values of the variables `names` as arithmetic or subscripted names,
 * `code` and the values of `codeNames` as commands.
 */
export interface Evaluated {
  readonly code: readonly string[];
  readonly codeNames: readonly string[];
  readonly names: readonly string[];
  readonly texts: readonly string[];
}

/**
 * A line that evaluates nothing.
 */
export const NOTHING: Evaluated = {
  code: [],
  codeNames: [],
  names: [],
  texts: [],
};

/**
 * What several parts of a line evaluate, together.
 */
export const merged = (all: readonly Evaluated[]): Evaluated => {
  return {
    code: Array.flatMap(all, Struct.get('code')),
    codeNames: Array.flatMap(all, Struct.get('codeNames')),
    names: Array.flatMap(all, Struct.get('names')),
    texts: Array.flatMap(all, Struct.get('texts')),
  };
};

/**
 * The text of word parts as written, without what an expansion or substitution would put in its place.
 */
export const literalText = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]): string => {
  return Array.join(
    Array.map(parts, (part) => {
      return Match.value(part).pipe(
        Match.tag('AnsiCQuoted', 'Escaped', 'Literal', 'SingleQuoted', ({ text }) => {
          return text;
        }),
        Match.tag('DoubleQuoted', ({ parts: inner }) => {
          return literalText(inner);
        }),
        Match.tag('Arithmetic', 'CommandSubstitution', 'Parameter', 'ProcessSubstitution', Function.constant(' ')),
        Match.exhaustive,
      );
    }),
    '',
  );
};

/**
 * The names of the variables some parts expand, inside double quotes and parameter expansions too.
 */
const parameterNames = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]): readonly string[] => {
  return Array.flatMap(parts, (part) => {
    if (Predicate.isTagged(part, 'DoubleQuoted')) {
      return parameterNames(part.parts);
    }

    if (Predicate.isTagged(part, 'Parameter')) {
      return [part.name, ...parameterNames(part.parts)];
    }

    return [];
  });
};

/**
 * The names a text holds, which arithmetic would read as variables.
 */
export const identifiers = (text: string) => {
  return pipe(
    text,
    String.matchAll(IDENTIFIER),
    Array.fromIterable,
    Array.map((match) => {
      return match[0];
    }),
  );
};

/**
 * What evaluating some parts as arithmetic or subscripted names reads: their text and the variables they name.
 */
export const evaluatedParts = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]): Evaluated => {
  const text = literalText(parts);

  return {
    ...NOTHING,
    names: [...identifiers(text), ...parameterNames(parts)],
    texts: [text],
  };
};

/**
 * Every argument word of a command, evaluated as arithmetic or subscripted names.
 */
const allArguments = (args: readonly Word[]) => {
  return merged(
    Array.map(args, ({ parts }) => {
      return evaluatedParts(parts);
    }),
  );
};

/**
 * Every argument word, evaluated when one of them is one of the given operators.
 */
const argumentsWith = (operators: readonly string[]) => {
  return (args: readonly Word[]) => {
    const evaluates = Array.some(args, ({ parts }) => {
      return Array.contains(operators, literalText(parts));
    });

    if (!evaluates) {
      return NOTHING;
    }

    return allArguments(args);
  };
};

/**
 * The programs whose arguments bash evaluates: `let`, `declare`, `typeset` and `local` (the subscript of every name they
 * set, every value with `-i`), `unset` and `read` (the names they are given), `printf -v` (the name after `-v`), the `-v`
 * test of `test`, `[` and `[[` and the arithmetic comparisons of `[[`, and `eval`, which runs its arguments as code.
 */
const EVALUATING_PROGRAMS = LookupTable.make({
  '[': argumentsWith(['-v']),
  '[[': argumentsWith(['-eq', '-ne', '-lt', '-le', '-gt', '-ge', '-v']),
  declare: allArguments,
  eval: (args: readonly Word[]): Evaluated => {
    const evaluated = allArguments(args);

    return {
      ...NOTHING,
      code: evaluated.texts,
      codeNames: evaluated.names,
    };
  },
  let: allArguments,
  local: allArguments,
  printf: (args: readonly Word[]) => {
    const index = Array.findFirstIndex(args, ({ parts }) => {
      return literalText(parts) === '-v';
    });

    const named = index.pipe(
      Option.flatMap((found) => {
        return Array.get(args, found + 1);
      }),
      Option.toArray,
    );

    return allArguments(named);
  },
  read: allArguments,
  test: argumentsWith(['-v']),
  typeset: allArguments,
  unset: allArguments,
});

/**
 * What a program evaluates of its argument words; nothing for a program that evaluates none.
 */
export const evaluatedArguments = (program: string, args: readonly Word[]) => {
  return Option.match(LookupTable.lookup(EVALUATING_PROGRAMS, program), {
    onNone: Function.constant(NOTHING),
    onSome: (evaluate) => {
      return evaluate(args);
    },
  });
};
