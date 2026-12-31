import { Array, Data, Effect, Function, Number, Option, pipe, Predicate, Record, String, Tuple } from 'effect';

import { packageText } from '#tests/helpers/package-files.ts';

/**
 * An expression of a table in C++: a call by its name with what it is given, braces being
 * one without a name; what names another expression; a number; or a text.
 */
export type CppExpression = Data.TaggedEnum<{
  readonly Call: {
    readonly given: readonly CppExpression[];
    readonly name: string;
  };
  readonly Name: {
    readonly name: string;
  };
  readonly Number: {
    readonly value: number;
  };
  readonly Text: {
    readonly text: string;
  };
}>;

/**
 * The constructors of an expression.
 */
const CppExpression = Data.taggedEnum<CppExpression>();

/**
 * A call of the table.
 */
export type CppCall = Data.TaggedEnum.Value<CppExpression, 'Call'>;

/**
 * The expressions of a table by the names it gives them.
 */
export type CppTable = {
  readonly [Name in string]: CppExpression;
};

/**
 * What stands where a call is given less than it is asked for.
 */
const NOTHING = CppExpression.Name({
  name: 'nothing',
});

/**
 * What an expression is made of: a text, a number, the start of a call or of braces, a name and an end.
 * The name of a field that braces set (`.Kind = `) and the type of a call (`<FPerihelionFixture>`) say nothing here.
 */
const TOKEN = /TEXT\("(?<text>[^"]*)"\)|\.\w+ = |(?<value>-?\d+(?:\.\d+)?)|(?<call>\w*)(?:<\w+>)?[({]|(?<name>\w+(?:::\w+)?)|(?<end>[)}])/gu;

/**
 * Whether an expression is a call.
 */
export const isCall = (expression: CppExpression): expression is CppCall => {
  return CppExpression.$is('Call')(expression);
};

/**
 * What a call is given at a place.
 */
export const givenAt = ({ given }: CppCall, place: number): CppExpression => {
  return Option.getOrElse(Array.get(given, place), Function.constant(NOTHING));
};

/**
 * What an expression is given, none for one that is no call.
 */
export const givenTo = (expression: CppExpression): readonly CppExpression[] => {
  if (!isCall(expression)) {
    return [];
  }

  return expression.given;
};

/**
 * The calls among some expressions.
 */
export const callsIn = (expressions: readonly CppExpression[]): readonly CppCall[] => {
  return Array.flatMap(expressions, (expression) => {
    if (!isCall(expression)) {
      return [];
    }

    return [expression];
  });
};

/**
 * The number an expression is.
 */
export const numberIn = (expression: CppExpression) => {
  if (!CppExpression.$is('Number')(expression)) {
    return Option.none();
  }

  return Option.some(expression.value);
};

/**
 * An expression as a line writes it, a call by its name.
 */
export const writtenAs = CppExpression.$match({
  Call: ({ name }) => {
    return name;
  },
  Name: ({ name }) => {
    return name;
  },
  Number: ({ value }) => {
    return `${value}`;
  },
  Text: ({ text }) => {
    return text;
  },
});

/**
 * What an expression means, by the names of the table: itself where it names nothing there.
 */
export const meantBy = (expression: CppExpression, table: CppTable): CppExpression => {
  if (!CppExpression.$is('Name')(expression)) {
    return expression;
  }

  return Option.match(Record.get(table, expression.name), {
    onNone: Function.constant(expression),
    onSome: (meant) => {
      return meantBy(meant, table);
    },
  });
};

/**
 * The open calls, the innermost last, with that one given another expression.
 */
const giving = (open: readonly CppCall[], expression: CppExpression): readonly CppCall[] => {
  const innermost = pipe(
    open,
    Array.takeRight(1),
    Array.map(({ given, name }) => {
      return CppExpression.Call({
        given: Array.append(given, expression),
        name,
      });
    }),
  );

  return [...Array.dropRight(open, 1), ...innermost];
};

/**
 * The name, text or number that a token is, none for one that says nothing.
 */
const valueOf = ({ groups = {} }: RegExpMatchArray): Option.Option<CppExpression> => {
  const { name, text, value } = groups;

  if (Predicate.isNotUndefined(name)) {
    return Option.some(
      CppExpression.Name({
        name,
      }),
    );
  }

  if (Predicate.isNotUndefined(text)) {
    return Option.some(
      CppExpression.Text({
        text,
      }),
    );
  }

  return pipe(
    Option.fromUndefinedOr(value),
    Option.flatMap(Number.parse),
    Option.map((number) => {
      return CppExpression.Number({
        value: number,
      });
    }),
  );
};

/**
 * The open calls after another token.
 */
const afterToken = (open: readonly CppCall[], token: RegExpMatchArray): readonly CppCall[] => {
  const { call: name, end } = token.groups ?? {};

  if (Predicate.isNotUndefined(name)) {
    const called = CppExpression.Call({
      given: [],
      name,
    });

    return Array.append(open, called);
  }

  if (Predicate.isNotUndefined(end)) {
    return pipe(open, Array.takeRight(1), Array.reduce(Array.dropRight(open, 1), giving));
  }

  return Option.match(valueOf(token), {
    onNone: Function.constant(open),
    onSome: (value) => {
      return giving(open, value);
    },
  });
};

/**
 * Reads the text of an expression.
 */
const expressionIn = (cpp: string) => {
  const outermost: readonly CppCall[] = [
    CppExpression.Call({
      given: [],
      name: 'text',
    }),
  ];

  return pipe(
    String.matchAll(cpp, TOKEN),
    Array.fromIterable,
    Array.reduce(outermost, afterToken),
    Array.head,
    Option.match({
      onNone: Function.constant(NOTHING),
      onSome: (text) => {
        return givenAt(text, 0);
      },
    }),
  );
};

/**
 * The expressions that a pattern finds in a text, each with its name.
 */
const found = (text: string, pattern: RegExp) => {
  return pipe(
    String.matchAll(text, pattern),
    Array.fromIterable,
    Array.map(({ groups = {} }) => {
      const { cpp = '', name = 'returned' } = groups;

      return Tuple.make(name, expressionIn(cpp));
    }),
  );
};

/**
 * Reads the function of a file of the stage's C++ that makes a table: each expression it gives a name, those
 * it makes for an `Entry` and the `Fields` it starts from included, and the one it returns, `returned`.
 */
export const readCppTable = Effect.fnUntraced(function* (file: readonly string[], name: string) {
  const text = yield* packageText('..', '..', 'apps', 'stage', 'Source', 'Perihelion', ...file);

  const table = pipe(
    String.split(text, `FHeld ${name}()`),
    Array.lastNonEmpty,
    (after) => {
      return Array.headNonEmpty(String.split(after, '\n\t\t}\n'));
    },
    String.replaceAll(/\/\/.*/gu, ''),
  );

  return Record.fromEntries([
    ...found(table, /^\t{3}const FHeld (?<name>\w+) = (?<cpp>.*?);$/gmsu),
    ...found(table, /^\t{3}const auto (?<name>\w+) = \[&\]\(const FHeld& Entry\) \{\s+return (?<cpp>.*?);\s+\};$/gmsu),
    ...found(table, /TArray<FField> (?<name>Fields)(?<cpp>\{.*?\});\n/gsu),
    ...found(table, /^\t{3}return (?<cpp>.*?);$/gmsu),
  ]);
});
