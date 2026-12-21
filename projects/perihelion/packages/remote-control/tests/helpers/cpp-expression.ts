import { Array, Function, Match, Number, Option, pipe, Result, String } from 'effect';

import { type CppUnreadable, cppUnreadable } from '#tests/helpers/cpp-failures.ts';
import { groupsOf } from '#tests/helpers/cpp-text.ts';

/**
 * The value of a name an expression of a file of the C++ holds (`Score::LoopSeconds`, `Head.FurthestPan()`), failing,
 * with the file it was met in, where the name is unknown.
 */
export type Resolve = (name: string, file: string) => Result.Result<number, CppUnreadable>;

/**
 * An expression of the C++ and the file that holds it.
 */
export interface Expression {
  readonly file: string;
  readonly text: string;
}

/**
 * A value read from the start of a list of tokens, and the tokens after it.
 */
interface Parsed {
  readonly rest: readonly string[];
  readonly value: number;
}

/**
 * How to read the tokens of an expression.
 */
interface Grammar {
  /**
   * The expression read.
   */
  readonly expression: Expression;
  /**
   * Reads the value the tokens start with from an operator level on.
   */
  readonly parse: (tokens: readonly string[], level: number) => Result.Result<Parsed, CppUnreadable>;
  /**
   * Resolves the names the expression holds.
   */
  readonly resolve: Resolve;
}

/**
 * A binary operator of C++ and what it does to two numbers.
 */
interface Operator {
  readonly apply: (left: number, right: number) => number;
  readonly symbol: string;
}

/**
 * A number shifted left: `1U << 6` is 64.
 */
const shiftedLeft = (left: number, right: number) => {
  return left * 2 ** right;
};

/**
 * A number divided by another as C++ divides doubles, a division by zero giving an infinity.
 */
const divided = (left: number, right: number) => {
  return left / right;
};

/**
 * The binary operators by their precedence, the loosest first.
 */
const LEVELS: readonly (readonly Operator[])[] = [
  [
    {
      apply: shiftedLeft,
      symbol: '<<',
    },
  ],
  [
    {
      apply: Number.sum,
      symbol: '+',
    },
    {
      apply: Number.subtract,
      symbol: '-',
    },
  ],
  [
    {
      apply: Number.multiply,
      symbol: '*',
    },
    {
      apply: divided,
      symbol: '/',
    },
  ],
];

/**
 * The tokens of an expression: numbers (`1U`, `2.0`), names with their namespaces, members and calls
 * (`Head.ColorWheel.Num()`), operators and brackets.
 */
const tokensOf = (expression: string) => {
  return Array.map(groupsOf(expression, /(?<token>\d+(?:\.\d+)?U?|[A-Za-z_]\w*(?:::\w+)*(?:\.\w+(?:\(\))?)*|<<|[-+*/()])/gu), ({ token = '' }) => {
    return token;
  });
};

/**
 * The value of one number or name.
 */
const requireTerm = (token: string, grammar: Grammar) => {
  return pipe(
    String.replace(token, /U$/u, ''),
    Number.parse,
    Option.match({
      onNone: () => {
        return grammar.resolve(token, grammar.expression.file);
      },
      onSome: Result.succeed,
    }),
  );
};

/**
 * The tokens left in an expression, as the failure of a read names what it found.
 */
const foundIn = (rest: readonly string[]) => {
  return Option.match(Array.head(rest), {
    onNone: Function.constant('its end'),
    onSome: () => {
      return Array.join(rest, ' ');
    },
  });
};

/**
 * The value of the bracketed expression the tokens start inside of, and the tokens after its closing bracket.
 */
const requireBracketed = (tokens: readonly string[], grammar: Grammar) => {
  return Result.flatMap(grammar.parse(tokens, 0), (parsed) => {
    if (Option.getOrUndefined(Array.head(parsed.rest)) !== ')') {
      return Result.fail(
        cppUnreadable({
          file: grammar.expression.file,
          found: foundIn(parsed.rest),
          sought: `the closing bracket of ${grammar.expression.text}`,
        }),
      );
    }

    return Result.succeed({
      rest: Array.drop(parsed.rest, 1),
      value: parsed.value,
    });
  });
};

/**
 * The value of the operand the tokens start with: a negated operand, a bracketed expression, a number or a name.
 */
const requireOperand = (token: string, rest: readonly string[], grammar: Grammar): Result.Result<Parsed, CppUnreadable> => {
  return Match.value(token).pipe(
    Match.when('-', () => {
      return Result.map(grammar.parse(rest, LEVELS.length), (parsed) => {
        return {
          rest: parsed.rest,
          value: -parsed.value,
        };
      });
    }),
    Match.when('(', () => {
      return requireBracketed(rest, grammar);
    }),
    Match.orElse(() => {
      return Result.map(requireTerm(token, grammar), (value) => {
        return {
          rest,
          value,
        };
      });
    }),
  );
};

/**
 * The value of the operations at one level that follow a value already read, each operand read a level tighter.
 */
const requireOperations = (parsed: Parsed, level: number, grammar: Grammar): Result.Result<Parsed, CppUnreadable> => {
  const operator = pipe(
    Array.head(parsed.rest),
    Option.flatMap((symbol) => {
      return Array.findFirst(LEVELS[level] ?? [], (candidate) => {
        return candidate.symbol === symbol;
      });
    }),
  );

  return Option.match(operator, {
    onNone: () => {
      return Result.succeed(parsed);
    },
    onSome: ({ apply }) => {
      return Result.flatMap(grammar.parse(Array.drop(parsed.rest, 1), level + 1), (right) => {
        return requireOperations(
          {
            rest: right.rest,
            value: apply(parsed.value, right.value),
          },
          level,
          grammar,
        );
      });
    },
  });
};

/**
 * The value the tokens start with at an operator level, the levels after it binding tighter and an operand the
 * tightest.
 */
const requireLevel = (tokens: readonly string[], level: number, grammar: Grammar) => {
  if (level === LEVELS.length) {
    return Option.match(Array.head(tokens), {
      onNone: () => {
        return Result.fail(
          cppUnreadable({
            file: grammar.expression.file,
            found: 'its end',
            sought: `an operand in ${grammar.expression.text}`,
          }),
        );
      },
      onSome: (token) => {
        return requireOperand(token, Array.drop(tokens, 1), grammar);
      },
    });
  }

  return Result.flatMap(grammar.parse(tokens, level + 1), (parsed) => {
    return requireOperations(parsed, level, grammar);
  });
};

/**
 * The value of an arithmetic expression of the C++ (`ActCount * Score::BeatsPerAct / Score::BeatsPerBar - 1`), its
 * names resolved, failing where a name is unknown or the expression does not parse whole.
 */
export const requireValue = (expression: Expression, resolve: Resolve) => {
  const grammar: Grammar = {
    expression,
    parse: (tokens, level) => {
      return requireLevel(tokens, level, grammar);
    },
    resolve,
  };

  return Result.flatMap(grammar.parse(tokensOf(expression.text), 0), (parsed) => {
    if (Array.isReadonlyArrayNonEmpty(parsed.rest)) {
      return Result.fail(
        cppUnreadable({
          file: expression.file,
          found: `${foundIn(parsed.rest)} after its value`,
          sought: `${expression.text} as one arithmetic expression`,
        }),
      );
    }

    return Result.succeed(parsed.value);
  });
};
