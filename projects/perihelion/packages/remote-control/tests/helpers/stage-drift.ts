import { Array, Function, HashSet, Match, Option, Order, pipe, Predicate, Record, Result, type Schema, String, Struct, Tuple } from 'effect';

import { STAGE_FUNCTIONS } from '#src/shared/api/stage-functions.ts';
import { LONGEST_ARTIST_NAME } from '#src/shared/model/show-start.ts';
import { COUNTS } from '#tests/helpers/client-counts.ts';
import { requireDeclaredFields } from '#tests/helpers/command-ranges.ts';
import { requireConstant, requireDefinitions, type StageSources } from '#tests/helpers/cpp-constants.ts';
import { requireCommandNumbers } from '#tests/helpers/cpp-fields.ts';
import { type Dictionary, type EnumValue, requireEnumValues } from '#tests/helpers/cpp-text.ts';
import { mergedFields } from '#tests/helpers/merged-fields.ts';
import type { Declared } from '#tests/helpers/range-declarations.ts';
import { ENUM_FIELDS } from '#tests/helpers/stage-sources.ts';
import { wireFields, wireNames, wireNumbers, wireText, wireUnreadable } from '#tests/helpers/wire-fields.ts';
import { rangeWorded } from '#tests/helpers/wire-ranges.ts';

/**
 * A function of the stage actor and the schema the client writes its command with.
 */
interface Command {
  readonly functionName: string;
  readonly schema: Schema.Top;
}

/**
 * A change of one of the stage's C++ files, as a change of the stage would make it.
 */
export interface Change {
  readonly file: keyof StageSources;
  readonly from: string;
  readonly to: string;
}

/**
 * Every function of the stage actor that takes a command, as the client's reference of them lists it.
 */
const COMMANDS: readonly Command[] = Array.flatMap(STAGE_FUNCTIONS, ({ name, takes }) => {
  return Array.map(Option.toArray(takes), ({ wire }) => {
    return {
      functionName: name,
      schema: wire,
    };
  });
});

/**
 * Every field the client writes, by its path from the function's
 * name, one of several forms of a choice as wide as the widest.
 */
const WIRE = mergedFields(
  Array.flatMap(COMMANDS, ({ functionName, schema }) => {
    return wireFields(functionName, schema);
  }),
);

/**
 * A range as the check words it.
 */
const worded = (lowest: number, highest: number) => {
  return `${lowest} to ${highest}`;
};

/**
 * A range that takes 0 beside it as the check words it.
 */
const orOff = (range: string) => {
  return `0, or ${range}`;
};

/**
 * Values as the check lists them.
 */
const listed = (values: readonly (number | string)[]) => {
  return pipe(
    values,
    Array.map((value) => {
      return `${value}`;
    }),
    Array.join(', '),
  );
};

/**
 * Every number the client writes.
 */
const NUMBERS = wireNumbers(WIRE);

/**
 * The numbers the client writes by their paths, for a look at each of the thousands of fields the guard declares.
 */
const NUMBERS_AT = Array.groupBy(NUMBERS, ({ path }) => {
  return path;
});

/**
 * A text of so many characters as the check words it.
 */
const textOf = (range: string) => {
  return `a text of ${range} characters`;
};

/**
 * What the client writes at a path that holds no number: a text,
 * of so many characters where its checks bound it, or no field.
 */
const textWrittenAt = (path: string) => {
  return Option.match(wireText(WIRE, path), {
    onNone: Function.constant('no field'),
    onSome: ({ length }) => {
      return Option.match(length, {
        onNone: Function.constant('a text'),
        onSome: () => {
          return textOf(rangeWorded(length));
        },
      });
    },
  });
};

/**
 * What the client writes at a path: a range, any number, a text, or no field.
 */
const writtenAt = (path: string) => {
  const field = Option.map(Record.get(NUMBERS_AT, path), Array.headNonEmpty);

  return Option.match(field, {
    onNone: () => {
      return textWrittenAt(path);
    },
    onSome: ({ mayBeOff, range }) => {
      if (mayBeOff) {
        return orOff(rangeWorded(range));
      }

      return rangeWorded(range);
    },
  });
};

/**
 * What the stage takes for a field it declares, as the client would write
 * it: a head's index from 0 on, its group's size checked on the whole entry.
 */
const declaredAs = (declared: Declared) => {
  return Match.value(declared).pipe(
    Match.withReturnType<string>(),
    Match.discriminators('kind')({
      // Its longest is the constant `client-counts.ts` compares.
      'artist-name': () => {
        return textOf(worded(1, LONGEST_ARTIST_NAME));
      },
      digest: Function.constant('a text'),
      'free-text': ({ longest }) => {
        return textOf(worded(1, longest));
      },
      'group-index': () => {
        return worded(0, Number.POSITIVE_INFINITY);
      },
      'layer-name': Function.constant('a text'),
      'preset-name': Function.constant('a text'),
      ranged: ({ highest, lowest }) => {
        return worded(lowest, highest);
      },
      'ranged-or-off': ({ highest, lowest }) => {
        return orOff(worded(lowest, highest));
      },
      refused: Function.constant('no field'),
      wrapped: Function.constant('any number'),
    }),
    Match.exhaustive,
  );
};

/**
 * What the stage takes for a field it declares, as a difference says it: a digest, which
 * is compared as any text, as what it is, so that a reader knows what the client lacks.
 */
const declaredWorded = (declared: Declared) => {
  if (declared.kind !== 'digest') {
    return declaredAs(declared);
  }

  return `${declaredAs(declared)}, a SHA-256 in small hexadecimal digits`;
};

/**
 * Whether the range of the field at a path hangs on the kind of the effect that holds it.
 */
const hangsOnKind = (path: string) => {
  return Option.isSome(String.match(path, /\.Effects\[\]\.(?:Amount|Size|Count)\..*(?:\bValue|Values\[\])$/u));
};

/**
 * Where the client and the stage's guard differ: a field the guard declares that the client writes
 * otherwise, a field the client bounds that the guard does not declare, which it would refuse where
 * the stage takes any number, and a node of the client the check cannot read. A colour's channels are
 * declared fields like any other (`R`, `G` and `B` 0 to 1), and so is the preset it follows, a text.
 *
 * Not compared: the strength, size and count of an effect on the screens, which the table declares as wide
 * as the widest kind takes them (`screen-tables.test.ts` compares each kind's own), and what the guard
 * bounds outside its table, in `RemoteControlGuard.cpp` itself: an integer field's type limits (a byte's 0
 * to 255, an `int32`'s), how many framing blades a command lists (`FramingBladeCount`), and a head's
 * `Index` within its group's size (the check reads the index from 0 on, the group's size checked on the
 * whole entry). That such a field takes no fraction is compared by {@link requireWholeDifferences}.
 */
export const requireRangeDifferences = (sources: StageSources) => {
  return Result.map(requireDeclaredFields(sources), (declared) => {
    const paths = HashSet.fromIterable(
      Array.map(declared, ({ path }) => {
        return path;
      }),
    );

    const differing = Array.filter(declared, (field) => {
      return !hangsOnKind(field.path) && declaredAs(field) !== writtenAt(field.path);
    });

    const undeclared = Array.filter(NUMBERS, ({ path, range }) => {
      return Option.isSome(range) && !HashSet.has(paths, path);
    });

    return {
      count: declared.length,
      differences: [
        ...Array.map(differing, (field) => {
          return `${field.path}: the stage takes ${declaredWorded(field)}, the client ${writtenAt(field.path)}`;
        }),
        ...Array.map(undeclared, ({ path }) => {
          return `${path}: the stage takes any number, the client ${writtenAt(path)}`;
        }),
        ...Array.map(wireUnreadable(WIRE), ({ path, what }) => {
          return `${path}: the client writes a node the check cannot read (${what})`;
        }),
      ],
    };
  });
};

/**
 * What a number takes as the check words it, by whether it takes whole
 * numbers alone: a field the stage declares as no number takes none.
 */
const takenBy = (isWhole: boolean | undefined) => {
  if (Predicate.isUndefined(isWhole)) {
    return 'no number';
  }

  if (isWhole) {
    return 'whole numbers alone';
  }

  return 'fractions too';
};

/**
 * Where the client and the types of the stage's command structs differ on whole numbers: the guard
 * refuses a fraction for an integer field, so the client must refuse it, and a number the client
 * writes must be one the stage declares. With how many numbers the client writes, each compared.
 */
export const requireWholeDifferences = ({ commandStructs }: StageSources) => {
  const declared = Result.all(
    Array.map(COMMANDS, ({ functionName }) => {
      return requireCommandNumbers(commandStructs, functionName);
    }),
  );

  return Result.map(declared, (commands) => {
    const stage: Dictionary<boolean> = pipe(
      Array.flatten(commands),
      Array.map(({ isWhole, path }) => {
        return Tuple.make(path, isWhole);
      }),
      Record.fromEntries,
    );

    const differing = Array.filter(NUMBERS, ({ isWhole, path }) => {
      return stage[path] !== isWhole;
    });

    return {
      count: NUMBERS.length,
      differences: Array.map(differing, ({ isWhole, path }) => {
        return `${path}: the stage takes ${takenBy(stage[path])}, the client ${takenBy(isWhole)}`;
      }),
    };
  });
};

/**
 * A value of an enum as the check words it: the name a command carries, with its enumerator where that is another.
 */
const enumValueWorded = ({ enumerator, name }: EnumValue) => {
  if (enumerator === name) {
    return name;
  }

  return `${name} (${enumerator})`;
};

/**
 * Where the client names the values of an enum otherwise than the
 * stage's header does, the headers in the order of `ENUM_FIELDS`.
 */
export const requireEnumDifferences = (headers: readonly string[]) => {
  const named = Array.map(Array.zip(ENUM_FIELDS, headers), ([{ header: file, name, path }, header]) => {
    return Result.map(requireEnumValues(file, header, name), (values) => {
      return {
        path,
        values,
        written: wireNames(WIRE, path),
      };
    });
  });

  return Result.map(Result.all(named), (enums) => {
    const differing = Array.filter(enums, ({ values, written }) => {
      const names = Array.map(values, ({ name }) => {
        return name;
      });

      return listed(Array.sort(written, Order.String)) !== listed(Array.sort(names, Order.String));
    });

    return Array.map(differing, ({ path, values, written }) => {
      return `${path}: the stage names ${listed(Array.map(values, enumValueWorded))}, the client ${listed(written)}`;
    });
  });
};

/**
 * Where the client counts the heads of each group, the Fixtures, the projectors or the
 * gap columns otherwise than the stage, or is built for another version of its API.
 */
export const requireCountDifferences = (sources: StageSources) => {
  return Result.gen(function* () {
    const definitions = yield* requireDefinitions(sources);

    const stage = yield* Result.all(
      Array.map(COUNTS, ({ name }) => {
        return requireConstant(definitions, name);
      }),
    );

    const differing = Array.filter(Array.zip(COUNTS, stage), ([{ client }, values]) => {
      return listed(client) !== listed(values);
    });

    return Array.map(differing, ([{ client, name }, values]) => {
      return `${name}: the stage ${listed(values)}, the client ${listed(client)}`;
    });
  });
};

/**
 * The stage's C++ with one text changed.
 */
export const changed = (sources: StageSources, { file, from, to }: Change): StageSources => {
  return Struct.assign(sources, Record.singleton(file, String.replace(sources[file], from, to)));
};
