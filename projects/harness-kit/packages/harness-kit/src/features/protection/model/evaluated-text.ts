import { LookupTable } from '@microeinhundert/effect-kit';
import type { ArithmeticPart, DoubleQuotedPart, Word, WordPart } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, String, Struct } from 'effect';

/**
 * A name in evaluated text, which arithmetic reads as a variable.
 */
const IDENTIFIER = /[A-Za-z_]\w*/gu;

/**
 * A name arithmetic reads as a variable: not a base's digits (`16#ff`), a number's letters (`0x1f`), a parameter's
 * name or an option's (`-eq`).
 */
const ARITHMETIC_NAME = /(?<![\w#.$-])[A-Za-z_]\w*/gu;

/**
 * The subscripts of text bash reads as a variable name (`a[i]` of `unset 'a[i]'`), which it evaluates as arithmetic.
 */
const SUBSCRIPT = /\[([^\]]*)\]/gu;

/**
 * What a command line evaluates, which a guard must know to tell what the line runs.
 */
export interface Evaluated {
  /**
   * The texts bash evaluates as commands.
   */
  readonly code: readonly string[];
  /**
   * The variables whose values bash evaluates as commands.
   */
  readonly codeNames: readonly string[];
  /**
   * The variables whose values bash evaluates as arithmetic or subscripted names.
   */
  readonly names: readonly string[];
  /**
   * The variables whose values bash evaluates in any of these ways.
   */
  readonly reads: readonly string[];
  /**
   * The texts bash evaluates as arithmetic or subscripted names.
   */
  readonly texts: readonly string[];
}

/**
 * A line that evaluates nothing.
 */
export const NOTHING: Evaluated = {
  code: [],
  codeNames: [],
  names: [],
  reads: [],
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
    reads: Array.flatMap(all, Struct.get('reads')),
    texts: Array.flatMap(all, Struct.get('texts')),
  };
};

/**
 * The text of word parts as written, without what an expansion or substitution would put in its place, and without an
 * array value's elements.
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
        Match.tag('Arithmetic', 'ArrayValue', 'CommandSubstitution', 'Parameter', 'ProcessSubstitution', Function.constant(' ')),
        Match.exhaustive,
      );
    }),
    '',
  );
};

/**
 * The names of the variables some parts expand, inside double quotes and parameter expansions too; not those of an
 * array value's elements, which bash does not evaluate (`arrayEvaluated` reads an element's index). Every kind of part
 * is named, so that a new one fails the type check instead of reading as text.
 */
const parameterNames = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]): readonly string[] => {
  return Array.flatMap(parts, (part): readonly string[] => {
    return Match.value(part).pipe(
      Match.tag('DoubleQuoted', ({ parts: inner }) => {
        return parameterNames(inner);
      }),
      Match.tag('Parameter', ({ name, parts: inner }) => {
        return [name, ...parameterNames(inner)];
      }),
      Match.tag('AnsiCQuoted', 'Arithmetic', 'ArrayValue', 'CommandSubstitution', 'Escaped', 'Literal', 'ProcessSubstitution', 'SingleQuoted', Function.constant([])),
      Match.exhaustive,
    );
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
 * The names arithmetic text reads as variables.
 */
export const arithmeticNames = (text: string) => {
  return pipe(
    text,
    String.matchAll(ARITHMETIC_NAME),
    Array.fromIterable,
    Array.map((match) => {
      return match[0];
    }),
  );
};

/**
 * The names the subscripts of text read as variables, which bash evaluates when it reads the text as a name.
 */
const subscriptNames = (text: string) => {
  return pipe(
    text,
    String.matchAll(SUBSCRIPT),
    Array.fromIterable,
    Array.flatMap((match) => {
      return arithmeticNames(match[1] ?? '');
    }),
  );
};

/**
 * What evaluating some parts as arithmetic or subscripted names reads: their text and the variables they name; every
 * name in the text and every expanded variable is read as arithmetic.
 */
export const evaluatedParts = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]): Evaluated => {
  const text = literalText(parts);

  return {
    ...NOTHING,
    names: [...identifiers(text), ...parameterNames(parts)],
    reads: [...arithmeticNames(text), ...parameterNames(parts)],
    texts: [text],
  };
};

/**
 * What reading some parts as a variable name reads (`unset`, `read`, `printf -v`, a `-v` test): as `evaluatedParts`,
 * but only the names in its subscripts and the expanded variables are read as arithmetic.
 */
const namedParts = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]): Evaluated => {
  const text = literalText(parts);

  return {
    ...evaluatedParts(parts),
    reads: [...subscriptNames(text), ...parameterNames(parts)],
  };
};

/**
 * Whether an option word of an assigning builtin holds a letter: `i` for `declare -ai`, `A` for `local -A`.
 */
export const optionHolds = (args: readonly Word[], letter: string) => {
  return Array.some(args, ({ parts }) => {
    const text = literalText(parts);

    return pipe(text, String.startsWith('-')) && pipe(text, String.includes(letter));
  });
};

/**
 * The elements of the array values among some parts.
 */
const arrayElements = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]) => {
  return Array.flatMap(parts, (part) => {
    if (!Predicate.isTagged(part, 'ArrayValue')) {
      return [];
    }

    return part.elements;
  });
};

/**
 * What assigning the array values among some parts evaluates: the index of each `[index]=` element, read as a
 * subscript; and with `integer`, every element as arithmetic. An associative array (`declare -A`) evaluates no index.
 */
export const arrayEvaluated = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[], { associative, integer }: { readonly associative: boolean; readonly integer: boolean }): Evaluated => {
  return merged(
    Array.map(arrayElements(parts), (element) => {
      if (integer) {
        return evaluatedParts(element.parts);
      }

      if (associative || !pipe(literalText(element.parts), String.startsWith('['))) {
        return NOTHING;
      }

      return namedParts(element.parts);
    }),
  );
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
 * Every argument word, read as a variable name.
 */
const allNames = (args: readonly Word[]) => {
  return merged(
    Array.map(args, ({ parts }) => {
      return namedParts(parts);
    }),
  );
};

/**
 * The arithmetic comparisons of `[[`, whose operands it evaluates as arithmetic.
 */
const ARITHMETIC_COMPARISONS = ['-eq', '-ne', '-lt', '-le', '-gt', '-ge'];

/**
 * The words next to each of the given operators among some arguments.
 */
const operandsOf = (args: readonly Word[], operators: readonly string[], offsets: readonly number[]) => {
  return Array.flatMap(args, (word, index) => {
    if (!Array.contains(operators, literalText(word.parts))) {
      return [];
    }

    return Array.getSomes(
      Array.map(offsets, (offset) => {
        return Array.get(args, index + offset);
      }),
    );
  });
};

/**
 * What a test evaluates when one of its arguments is an operator that evaluates (`-v`, and for `[[` the arithmetic
 * comparisons): the text of every argument, the operand of `-v` read as a name and the operands of a comparison as
 * arithmetic.
 */
const testArguments = (comparisons: readonly string[]) => {
  return (args: readonly Word[]): Evaluated => {
    const named = operandsOf(args, ['-v'], [1]);
    const compared = operandsOf(args, comparisons, [-1, 1]);

    if (Array.isReadonlyArrayEmpty(named) && Array.isReadonlyArrayEmpty(compared)) {
      return NOTHING;
    }

    return {
      ...allArguments(args),
      reads: merged([allNames(named), allArguments(compared)]).reads,
    };
  };
};

/**
 * What an assigning builtin evaluates of its arguments: the subscript of every name it sets and of every `[index]=`
 * element of an array value it assigns (none for an associative array, `-A`), and every value and element too as
 * arithmetic when an option holds `i` (`declare -i`).
 */
const declaredArguments = (args: readonly Word[]): Evaluated => {
  const integer = optionHolds(args, 'i');

  const arrays = merged(
    Array.map(args, ({ parts }) => {
      return arrayEvaluated(parts, {
        associative: optionHolds(args, 'A'),
        integer,
      });
    }),
  );

  if (!integer) {
    return merged([allNames(args), arrays]);
  }

  const values = Array.flatMap(args, ({ parts }) => {
    const text = literalText(parts);

    if (pipe(text, String.startsWith('-'))) {
      return [];
    }

    return arithmeticNames(pipe(text, String.split('='), Array.drop(1), Array.join('=')));
  });

  return merged([
    {
      ...allArguments(args),
      reads: [...allNames(args).reads, ...values],
    },
    arrays,
  ]);
};

/**
 * The programs whose arguments bash evaluates: `let`, `declare`, `typeset` and `local` (the subscript of every name
 * they set, every value with `-i`), `unset` and `read` (the names they are given), `printf -v` (the name after `-v`),
 * the `-v` test of `test`, `[` and `[[` and the arithmetic comparisons of `[[`, and `eval`, which runs its arguments as
 * code.
 */
const EVALUATING_PROGRAMS = LookupTable.make({
  '[': testArguments([]),
  '[[': testArguments(ARITHMETIC_COMPARISONS),
  declare: declaredArguments,
  eval: (args: readonly Word[]): Evaluated => {
    const evaluated = allArguments(args);

    return {
      ...NOTHING,
      code: evaluated.texts,
      codeNames: evaluated.names,
      reads: evaluated.reads,
    };
  },
  let: allArguments,
  local: declaredArguments,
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

    return allNames(named);
  },
  read: allNames,
  test: testArguments([]),
  typeset: declaredArguments,
  unset: allNames,
});

/**
 * What a program evaluates of its argument words; nothing for a program that evaluates none.
 */
export const evaluatedArguments = (program: string, args: readonly Word[]) => {
  return Option.match(EVALUATING_PROGRAMS.lookup(program), {
    onNone: Function.constant(NOTHING),
    onSome: (evaluate) => {
      return evaluate(args);
    },
  });
};
