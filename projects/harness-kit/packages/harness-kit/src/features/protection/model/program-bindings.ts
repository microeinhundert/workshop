import { LookupTable } from '@microeinhundert/effect-kit';
import { type ArithmeticPart, type DoubleQuotedPart, Literal, type SimpleCommand, Word, type WordPart } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, Result, String } from 'effect';

import { literalText } from '#src/features/protection/model/evaluated-text.ts';
import { partsText } from '#src/features/protection/model/line-variables.ts';

/**
 * Whether a word part is unquoted text.
 */
const isLiteral = (node: WordPart): node is Literal => {
  return Predicate.isTagged(node, 'Literal');
};

/**
 * How a command line binds a variable:
 *
 * - `value`: a plain assignment, `d=x` alone or `export d=x`, whose value is its word.
 * - `list`: a `for … in` loop, whose values are the words of its list.
 * - `number`: arithmetic (`(( i = 0 ))`, `i++`, `let`), which leaves a number.
 * - `unknown`: anything that sets a value the line does not hold: `read`, `mapfile`, `getopts`, `printf -v`, `unset`,
 *   `${d:=…}`, an appending `+=`, a `NAME=value` before a command, or an assigning builtin given options.
 */
export type BindingKind = 'list' | 'number' | 'unknown' | 'value';

/**
 * A variable a command binds: its name, how it binds it, the words that give its value and whether the binding only
 * sets the variable.
 */
export interface FoundBinding {
  /**
   * Whether the binding only sets the variable without reading it first (an assignment, not `i++` or `i+=1`).
   */
  readonly defines: boolean;
  /**
   * How the command binds the variable.
   */
  readonly kind: BindingKind;
  readonly name: string;
  /**
   * The words that give its value (the value of a `value`, the list of a `list`).
   */
  readonly words: readonly Word[];
}

/**
 * The words that run the next word as a builtin: `builtin read`, `command export`.
 */
const BUILTIN_WRAPPERS = ['builtin', 'command'];

/**
 * A variable name.
 */
const NAME = /^[A-Za-z_]\w*$/u;

/**
 * An argument of an assigning builtin that assigns: its name, then `=`.
 */
const ASSIGNED_NAME = /^([A-Za-z_]\w*)=/u;

/**
 * An assignment in arithmetic text: a name, a subscript or none, an operator or none, then `=` (not `==`); a plain `=`
 * sets the variable without reading it.
 */
const ARITHMETIC_ASSIGNMENT = /(?<![\w$#.])([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*(<<|>>|[-+*/%&^|])?=(?!=)/gu;

/**
 * An increment or a decrement in arithmetic text, before or after its name.
 */
const ARITHMETIC_STEP = /(?<![\w$#.])([A-Za-z_]\w*)\s*(?:\+\+|--)|(?:\+\+|--)\s*([A-Za-z_]\w*)/gu;

/**
 * A parameter expansion's operator that assigns its variable when it is unset or empty: `${d=x}`, `${d:=x}`.
 */
const ASSIGNING_OPERATOR = /^:?=/u;

/**
 * Whether a text is a variable name.
 */
const isName = (text: string) => {
  return NAME.test(text);
};

/**
 * A binding of the given kind with no words, defining only for a `value`.
 */
export const bound = (kind: BindingKind) => {
  return (name: string): FoundBinding => {
    return {
      defines: kind === 'value',
      kind,
      name,
      words: [],
    };
  };
};

/**
 * The variables arithmetic text assigns: `number` bindings, defining for a plain `=`.
 */
export const arithmeticBindings = (text: string): readonly FoundBinding[] => {
  const assigned = pipe(
    text,
    String.matchAll(ARITHMETIC_ASSIGNMENT),
    Array.fromIterable,
    Array.map((match): FoundBinding => {
      return {
        defines: Predicate.isUndefined(match[2]),
        kind: 'number',
        name: match[1] ?? '',
        words: [],
      };
    }),
  );

  const stepped = pipe(
    text,
    String.matchAll(ARITHMETIC_STEP),
    Array.fromIterable,
    Array.map((match) => {
      return bound('number')(match[1] ?? match[2] ?? '');
    }),
  );

  return [...assigned, ...stepped];
};

/**
 * The variables some word parts bind as they expand: an assigning operator (`${d:=x}`) and the arithmetic of `$((…))`,
 * inside double quotes and nested expansions too.
 */
export const partsBindings = (parts: readonly (ArithmeticPart | DoubleQuotedPart | WordPart)[]): readonly FoundBinding[] => {
  return Array.flatMap(parts, (part): readonly FoundBinding[] => {
    return Match.value(part).pipe(
      Match.tag('DoubleQuoted', ({ parts: inner }) => {
        return partsBindings(inner);
      }),
      Match.tag('Arithmetic', ({ parts: inner, text }) => {
        return [...arithmeticBindings(text), ...partsBindings(inner)];
      }),
      Match.tag('Parameter', ({ name, parts: inner }) => {
        const assigning = Array.filter([name], () => {
          return ASSIGNING_OPERATOR.test(literalText(inner));
        });

        return [...Array.map(assigning, bound('unknown')), ...partsBindings(inner)];
      }),
      Match.tag('ArrayValue', ({ elements }) => {
        return Array.flatMap(elements, ({ parts: inner }) => {
          return partsBindings(inner);
        });
      }),
      Match.tag('AnsiCQuoted', 'CommandSubstitution', 'Escaped', 'Literal', 'ProcessSubstitution', 'SingleQuoted', Function.constant([])),
      Match.exhaustive,
    );
  });
};

/**
 * The plain text of a word, a space for each expansion.
 */
const wordName = ({ parts }: Word) => {
  return literalText(parts);
};

/**
 * The words of a command that are variable names.
 */
const nameWords = (words: readonly Word[]) => {
  return Array.filterMap(words, (word) => {
    const text = wordName(word);

    if (!isName(text)) {
      return Result.failVoid;
    }

    return Result.succeed(text);
  });
};

/**
 * The word after an option, such as the name after `printf -v`.
 */
const afterOption = (words: readonly Word[], option: string) => {
  return pipe(
    Array.findFirstIndex(words, (word) => {
      return wordName(word) === option;
    }),
    Option.flatMap((index) => {
      return Array.get(words, index + 1);
    }),
    Option.map(wordName),
    Option.filter(isName),
    Option.toArray,
  );
};

/**
 * The value of an assigning builtin's `name=value` argument, as a word: the text after the `=`, then the rest.
 */
const assignedValue = (word: Word, first: Literal, name: string) => {
  return Word.make({
    parts: [
      Literal.make({
        span: first.span,
        text: pipe(first.text, String.slice(name.length + 1)),
      }),
      ...Array.drop(word.parts, 1),
    ],
    span: word.span,
  });
};

/**
 * The variable an argument of an assigning builtin assigns (`d=x` of `export d=x`) with its value as a word, or its bare
 * name, which the builtin may leave unset or empty.
 */
const builtinArgument = (word: Word): Option.Option<FoundBinding> => {
  return pipe(
    Array.head(word.parts),
    Option.filter(isLiteral),
    Option.flatMap((first) => {
      const assigned = ASSIGNED_NAME.exec(first.text);

      if (Predicate.isNull(assigned)) {
        return Option.map(Option.liftPredicate(wordName(word), isName), bound('unknown'));
      }

      const name = assigned[1] ?? '';

      return Option.some({
        defines: true,
        kind: 'value',
        name,
        words: [assignedValue(word, first, name)],
      });
    }),
  );
};

/**
 * `unknown` bindings of the given names.
 */
const unknownNames = (names: readonly string[]) => {
  return Array.map(names, bound('unknown'));
};

/**
 * Whether a word is an option of a builtin, `-x` or `+x`.
 */
const isOption = (word: Word) => {
  return /^[-+]/u.test(wordName(word));
};

/**
 * The variables an assigning builtin binds: `value` bindings of its `name=value` arguments, or, when it is given an
 * option (`declare -n`, `export -f`), `unknown` bindings of every name.
 */
const builtinBindings = (args: readonly Word[]): readonly FoundBinding[] => {
  const found = Array.getSomes(Array.map(args, builtinArgument));

  if (!Array.some(args, isOption)) {
    return found;
  }

  return Array.map(found, ({ name }) => {
    return bound('unknown')(name);
  });
};

/**
 * The variables a program binds from its arguments, by program name: the assigning builtins, `read`, `mapfile`,
 * `getopts`, `printf -v`, `wait -p`, `unset` and `let`.
 */
const BINDING_PROGRAMS = LookupTable.make({
  declare: builtinBindings,
  export: builtinBindings,
  getopts: (args: readonly Word[]) => {
    return unknownNames(['OPTARG', 'OPTIND', ...nameWords(args)]);
  },
  let: (args: readonly Word[]) => {
    return Array.flatMap(args, ({ parts }) => {
      return arithmeticBindings(partsText(parts));
    });
  },
  local: builtinBindings,
  mapfile: (args: readonly Word[]) => {
    return unknownNames(['MAPFILE', ...nameWords(args)]);
  },
  printf: (args: readonly Word[]) => {
    return unknownNames(afterOption(args, '-v'));
  },
  read: (args: readonly Word[]) => {
    return unknownNames(['REPLY', ...nameWords(args)]);
  },
  readarray: (args: readonly Word[]) => {
    return unknownNames(['MAPFILE', ...nameWords(args)]);
  },
  readonly: builtinBindings,
  typeset: builtinBindings,
  unset: (args: readonly Word[]) => {
    return unknownNames(nameWords(args));
  },
  wait: (args: readonly Word[]) => {
    return unknownNames(afterOption(args, '-p'));
  },
});

/**
 * The variables a program binds from its arguments; none for a program that binds none.
 */
const programBindings = (program: string, args: readonly Word[]): readonly FoundBinding[] => {
  return Option.match(BINDING_PROGRAMS.lookup(program), {
    onNone: Function.constant([]),
    onSome: (bind) => {
      return bind(args);
    },
  });
};

/**
 * The variables a simple command binds: its assignments (`value` alone, `unknown` before a command, appending or
 * setting an element, `a[0]=x`), and
 * what its program binds from its arguments, behind `builtin` or `command` too.
 */
export const simpleBindings = (command: SimpleCommand): readonly FoundBinding[] => {
  const alone = Array.isReadonlyArrayEmpty(command.words);

  const assigned = Array.map(command.assignments, ({ append, name, subscript, value }): FoundBinding => {
    if (!alone || append || Option.isSome(subscript)) {
      return bound('unknown')(name);
    }

    return {
      defines: true,
      kind: 'value',
      name,
      words: [value],
    };
  });

  const run = Array.dropWhile(command.words, (word) => {
    return Array.contains(BUILTIN_WRAPPERS, wordName(word));
  });

  const programs = Option.match(Array.head(run), {
    onNone: Function.constant([]),
    onSome: (first) => {
      return programBindings(wordName(first), Array.drop(run, 1));
    },
  });

  return [...assigned, ...programs];
};
