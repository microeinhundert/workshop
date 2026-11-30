import { Array, Filter, Option, Order, pipe, type Predicate, Record, Result, Tuple } from 'effect';

import { splitName } from './effect-installed-helpers.ts';
import type { Classification } from './effect-signatures.ts';

/**
 * The widest a line of a list of names is.
 */
const LINE_WIDTH = 100;

/**
 * How far a list of names is indented.
 */
const INDENT = '      ';

/**
 * One module's helpers that a table lists, by the number the table keys them with.
 */
type Numbered = {
  readonly [Key in string]: {
    readonly [key: string]: readonly string[];
  };
};

/**
 * A table of the generated source: what it is called and documented as, and which helpers it lists with which number.
 */
interface NumberedTable {
  readonly documentation: readonly string[];
  readonly name: string;
  readonly pick: (classification: Classification) => Option.Option<number>;
}

/**
 * A table of the generated source that lists helpers by module only.
 */
interface FlatTable {
  readonly documentation: readonly string[];
  readonly keep: Predicate.Predicate<Classification>;
  readonly name: string;
}

/**
 * The tables of helpers by module and by number.
 */
const NUMBERED_TABLES: readonly NumberedTable[] = [
  {
    documentation: [
      'The fewest arguments that make a call of a helper data-first, by module and by that number: the widest data-last',
      'overload takes fewer arguments, or the `dual` of the helper asks for that many. `Option.getOrElse(maybe, f)` passes 2,',
      '`Option.getOrElse(f)` is its data-last form.',
    ],
    name: 'DUAL_THRESHOLDS',
    pick: (helper) => {
      return helper.threshold;
    },
  },
  {
    documentation: ['The helpers whose `dual` is `typeof args[N] === "function"`, by module and by N: a call whose argument N is a function', 'expression is data-first.'],
    name: 'FUNCTION_ARGUMENTS',
    pick: (helper) => {
      return helper.functionAt;
    },
  },
  {
    documentation: ['The helpers whose data-last form takes a function or options at index N where the data-first form has a string, a template', 'literal or an array, by module and by N: a call whose argument N is one is data-first.'],
    name: 'STRING_ARGUMENTS',
    pick: (helper) => {
      return helper.stringAt;
    },
  },
  {
    documentation: ['The helpers whose data-last form takes options at index N where the data-first form has a number, by module and by N: a call', 'whose argument N is a numeric literal is data-first.'],
    name: 'NUMBER_ARGUMENTS',
    pick: (helper) => {
      return helper.numberAt;
    },
  },
];

/**
 * The tables of helpers by module.
 */
const FLAT_TABLES: readonly FlatTable[] = [
  {
    documentation: ['The helpers that take their configuration first and return a `dual`, by module: `Option.containsWith(equivalence)` returns a', 'function that takes its data first or last.'],
    keep: (helper) => {
      return helper.configured;
    },
    name: 'CONFIGURED_DUALS',
  },
  {
    documentation: ['The helpers whose data-first form takes the data first and whose data-last form never takes a `pipe` there, by module: a', 'call with a `pipe` as its first argument is data-first.'],
    keep: (helper) => {
      return helper.firstArgument;
    },
    name: 'FIRST_ARGUMENTS',
  },
  {
    documentation: ['The helpers whose one required argument is their data, by module, so a bare reference is a `pipe` step:', '`pipe(value, String.trimEnd)`.'],
    keep: (helper) => {
      return helper.unary;
    },
    name: 'UNARY_NAMES',
  },
];

/**
 * The names of a list laid out in lines, each as wide as `LINE_WIDTH` allows.
 */
const lines = (names: readonly string[]): string => {
  const laidOut = Array.reduce(names, Array.empty<string>(), (accumulated, name) => {
    return pipe(
      Array.last(accumulated),
      Option.filter((line) => {
        return line.length + name.length + 1 + INDENT.length <= LINE_WIDTH;
      }),
      Option.match({
        onNone: () => {
          return [...accumulated, name];
        },
        onSome: (line) => {
          return [...Array.dropRight(accumulated, 1), Array.join([line, name], ' ')];
        },
      }),
    );
  });

  return pipe(
    laidOut,
    Array.map((line) => {
      return Array.join([INDENT, line], '');
    }),
    Array.join('\n'),
    (body) => {
      return `\`\n${body}\n  \``;
    },
  );
};

/**
 * The helpers a classification selects, by module, sorted by name.
 */
const namesByModule = (
  helpers: { readonly [key: string]: Classification },
  keep: Predicate.Predicate<Classification>,
): {
  readonly [key: string]: readonly string[];
} => {
  return pipe(
    Record.toEntries(helpers),
    Array.filterMap((entry) => {
      return pipe(
        entry,
        Filter.fromPredicate(([, classification]) => {
          return keep(classification);
        }),
        Result.map(([name]) => {
          return splitName(name);
        }),
      );
    }),
    Array.sort(Order.Tuple([Order.String, Order.String])),
    Array.groupBy(([module]) => {
      return module;
    }),
    Record.map(
      Array.map(([, helper]) => {
        return helper;
      }),
    ),
  );
};

/**
 * The names of a group of helpers of one module, by the number each has, sorted by name.
 */
const numbered = (
  group: readonly (readonly [string, number])[],
): {
  readonly [key: string]: readonly string[];
} => {
  return pipe(
    group,
    Array.sort(
      Order.mapInput(Order.String, ([name]: readonly [string, number]) => {
        return name;
      }),
    ),
    Array.groupBy(([, value]) => {
      return `${value}`;
    }),
    Record.map(
      Array.map(([name]) => {
        return splitName(name)[1];
      }),
    ),
  );
};

/**
 * The helpers whose classification gives a number, by module and by that number, sorted by name.
 */
const numberedByModule = (helpers: { readonly [key: string]: Classification }, pick: (classification: Classification) => Option.Option<number>): Numbered => {
  return pipe(
    Record.toEntries(helpers),
    Array.flatMap(([name, classification]) => {
      return Option.toArray(
        Option.map(pick(classification), (value) => {
          return Tuple.make(name, value);
        }),
      );
    }),
    Array.groupBy(([name]) => {
      return splitName(name)[0];
    }),
    Record.map(numbered),
  );
};

/**
 * A key of an object literal, quoted when it is no identifier.
 */
const key = (name: string): string => {
  if (/^[A-Za-z_]\w*$/u.test(name)) {
    return name;
  }

  return `'${name}'`;
};

/**
 * The source of a list of entries of an object literal, one per line.
 */
const joined = (entries: readonly string[]): string => {
  return Array.join(entries, '\n');
};

/**
 * The source of a table of lists of helpers by module.
 */
const renderFlat = (table: { readonly [key: string]: readonly string[] }): string => {
  return pipe(
    Record.toEntries(table),
    Array.map(([module, names]) => {
      return `  ${key(module)}: ${lines(names)},`;
    }),
    joined,
  );
};

/**
 * The source of the lists of one module of a table by number.
 */
const renderModule = (byNumber: { readonly [key: string]: readonly string[] }): string => {
  return pipe(
    Record.toEntries(byNumber),
    Array.map(([number, names]) => {
      return `    ${number}: ${lines(names)},`;
    }),
    joined,
  );
};

/**
 * The source of a table of lists of helpers by module and by number.
 */
const renderNumbered = (table: Numbered): string => {
  return pipe(
    Record.toEntries(table),
    Array.map(([module, byNumber]) => {
      return `  ${key(module)}: {\n${renderModule(byNumber)}\n  },`;
    }),
    joined,
  );
};

/**
 * An exported table of the generated source: its name and type, the documentation of what it lists and its body.
 */
interface Declaration {
  readonly body: string;
  readonly documentation: readonly string[];
  readonly name: string;
  readonly type: string;
}

/**
 * The source of one exported table, with the documentation of what it lists.
 */
const exported = ({ body, documentation, name, type }: Declaration): string => {
  const doc = pipe(
    documentation,
    Array.map((line) => {
      return ` * ${line}`;
    }),
    joined,
  );

  return `/**\n${doc}\n */\nexport const ${name}: ${type} = {\n${body}\n};\n`;
};

/**
 * The source of `effect-helper-names.ts`: the tables `studio/prefer-pipe` reads, from the classification of the installed
 * helpers.
 */
export const renderHelperNames = (helpers: { readonly [key: string]: Classification }): string => {
  const numberedSources = Array.map(NUMBERED_TABLES, ({ documentation, name, pick }) => {
    return exported({
      body: renderNumbered(numberedByModule(helpers, pick)),
      documentation,
      name,
      type: '{ readonly [key: string]: { readonly [key: string]: string } }',
    });
  });

  const flatSources = Array.map(FLAT_TABLES, ({ documentation, keep, name }) => {
    return exported({
      body: renderFlat(namesByModule(helpers, keep)),
      documentation,
      name,
      type: '{ readonly [key: string]: string }',
    });
  });

  return joined(['// Generated by `npm run generate:effect-helpers` from the installed Effect sources. Do not edit.', '', ...numberedSources, ...flatSources]);
};
