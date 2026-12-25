import { Array, Function, Match, Option, Order, pipe, Predicate, Record, Result, type Schema, String, Struct, Tuple } from 'effect';

import { STAGE_FUNCTIONS } from '#src/shared/api/stage-functions.ts';
import { FIXTURE_GROUP_SIZES, FixtureGroup } from '#src/shared/model/fixture-groups.ts';
import { FIXTURE_COUNT } from '#src/shared/model/fixtures-command.ts';
import { GAP_COLUMN_COUNT, LASER_COUNT } from '#src/shared/model/lasers-command.ts';
import { PIXEL_LINE_COUNT, PIXEL_LINE_METRES } from '#src/shared/model/pixel-lines-command.ts';
import { STAGE_API_VERSION } from '#src/shared/model/stage-api.ts';
import { STROBE_COLUMN_COUNT, STROBE_COUNT, STROBE_ROW_COUNT } from '#src/shared/model/strobes-command.ts';
import { type Declared, requireDeclaredFields } from '#tests/helpers/command-ranges.ts';
import { requireConstant, requireDefinitions, type StageSources } from '#tests/helpers/cpp-constants.ts';
import { requireCommandNumbers } from '#tests/helpers/cpp-fields.ts';
import { type Dictionary, requireEnumNames } from '#tests/helpers/cpp-text.ts';
import { ENUM_FIELDS } from '#tests/helpers/stage-sources.ts';
import { isWireText, wireFields, wireNames, wireNumbers, wireUnreadable } from '#tests/helpers/wire-fields.ts';
import { rangeWorded } from '#tests/helpers/wire-ranges.ts';

/**
 * A function of the stage actor and the schema the client writes its command with.
 */
interface Command {
  readonly functionName: string;
  readonly schema: Schema.Top;
}

/**
 * A count the client keeps, by the name of the stage's constant that holds it.
 */
interface Count {
  readonly client: readonly number[];
  readonly name: string;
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
 * The counts the client keeps of the stage's heads, Fixtures, projectors, gap columns, strobes and pixel lines, and the
 * version of its API.
 */
const COUNTS: readonly Count[] = [
  {
    client: Array.map(FixtureGroup.literals, (group) => {
      return FIXTURE_GROUP_SIZES.get(group) ?? 0;
    }),
    name: 'FixtureGroupSizes',
  },
  {
    client: [FIXTURE_COUNT],
    name: 'FixtureCount',
  },
  {
    client: [LASER_COUNT],
    name: 'LaserProjectorCount',
  },
  {
    client: [GAP_COLUMN_COUNT],
    name: 'Backdrop::GapCount',
  },
  {
    client: [STROBE_COUNT],
    name: 'StrobeCount',
  },
  {
    client: [STROBE_ROW_COUNT],
    name: 'StrobeRowCount',
  },
  {
    client: [STROBE_COLUMN_COUNT],
    name: 'StrobeColumnCount',
  },
  {
    client: [PIXEL_LINE_COUNT],
    name: 'PixelLineCount',
  },
  {
    client: [PIXEL_LINE_METRES],
    name: 'PixelTubesPerLine',
  },
  {
    client: [STAGE_API_VERSION],
    name: 'APerihelionStage::ApiVersion',
  },
];

/**
 * Every field the client writes, by its path from the function's name.
 */
const WIRE = Array.flatMap(COMMANDS, ({ functionName, schema }) => {
  return wireFields(functionName, schema);
});

/**
 * A range as the check words it.
 */
const worded = (lowest: number, highest: number) => {
  return `${lowest} to ${highest}`;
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
 * What the client writes at a path: a range, any number, a text, or no field.
 */
const writtenAt = (path: string) => {
  const field = Array.findFirst(wireNumbers(WIRE), (number) => {
    return number.path === path;
  });

  return Option.match(field, {
    onNone: () => {
      if (isWireText(WIRE, path)) {
        return 'a text';
      }

      return 'no field';
    },
    onSome: ({ range }) => {
      return rangeWorded(range);
    },
  });
};

/**
 * What the stage takes for a field it declares, as the client would write it: a head's index from 0 on, its group's
 * size checked on the whole entry.
 */
const declaredAs = (declared: Declared) => {
  return Match.value(declared).pipe(
    Match.discriminators('kind')({
      'group-index': () => {
        return worded(0, Number.POSITIVE_INFINITY);
      },
      'preset-name': Function.constant('a text'),
      ranged: ({ highest, lowest }) => {
        return worded(lowest, highest);
      },
      refused: Function.constant('no field'),
      wrapped: Function.constant('any number'),
    }),
    Match.exhaustive,
  );
};

/**
 * Where the client and the stage's guard differ: a field the guard declares that the client writes otherwise, a field
 * the client bounds that the guard does not declare, which it would refuse where the stage takes any number, and a
 * node of the client the check cannot read. A colour's channels are declared fields like any other (`R`, `G` and `B`
 * 0 to 1), and so is the preset it follows, a text.
 *
 * Not compared: what the guard bounds outside its table, in `RemoteControlGuard.cpp` itself: an integer field's type
 * limits (a byte's 0 to 255, an `int32`'s), how many framing blades a command lists (`FramingBladeCount`), and a
 * head's `Index` within its group's size (the check reads the index from 0 on, the group's size checked on the whole
 * entry). That such a field takes no fraction is compared by {@link requireWholeDifferences}.
 */
export const requireRangeDifferences = (sources: StageSources) => {
  return Result.map(requireDeclaredFields(sources), (declared) => {
    const paths = Array.map(declared, ({ path }) => {
      return path;
    });

    const differing = Array.filter(declared, (field) => {
      return declaredAs(field) !== writtenAt(field.path);
    });

    const undeclared = Array.filter(wireNumbers(WIRE), ({ path, range }) => {
      return Option.isSome(range) && !Array.contains(paths, path);
    });

    return {
      count: declared.length,
      differences: [
        ...Array.map(differing, (field) => {
          return `${field.path}: the stage takes ${declaredAs(field)}, the client ${writtenAt(field.path)}`;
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
 * What a number takes as the check words it, by whether it takes whole numbers alone: a field the stage declares as no
 * number takes none.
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
 * Where the client and the types of the stage's command structs differ on whole numbers: the guard refuses a fraction
 * for an integer field, so the client must refuse it, and a number the client writes must be one the stage declares.
 * With how many numbers the client writes, each compared.
 */
export const requireWholeDifferences = ({ commandStructs }: StageSources) => {
  const declared = Result.all(
    Array.map(COMMANDS, ({ functionName }) => {
      return requireCommandNumbers(commandStructs, functionName);
    }),
  );

  return Result.map(declared, (commands) => {
    const numbers = wireNumbers(WIRE);

    const stage: Dictionary<boolean> = pipe(
      Array.flatten(commands),
      Array.map(({ isWhole, path }) => {
        return Tuple.make(path, isWhole);
      }),
      Record.fromEntries,
    );

    const differing = Array.filter(numbers, ({ isWhole, path }) => {
      return stage[path] !== isWhole;
    });

    return {
      count: numbers.length,
      differences: Array.map(differing, ({ isWhole, path }) => {
        return `${path}: the stage takes ${takenBy(stage[path])}, the client ${takenBy(isWhole)}`;
      }),
    };
  });
};

/**
 * Where the client names the values of an enum otherwise than the stage's header does, the headers in the order of
 * `ENUM_FIELDS`.
 */
export const requireEnumDifferences = (headers: readonly string[]) => {
  const named = Array.map(Array.zip(ENUM_FIELDS, headers), ([{ header: file, name, path }, header]) => {
    return Result.map(requireEnumNames(file, header, name), (names) => {
      return {
        names,
        path,
        written: wireNames(WIRE, path),
      };
    });
  });

  return Result.map(Result.all(named), (enums) => {
    const differing = Array.filter(enums, ({ names, written }) => {
      return listed(Array.sort(written, Order.String)) !== listed(Array.sort(names, Order.String));
    });

    return Array.map(differing, ({ names, path, written }) => {
      return `${path}: the stage names ${listed(names)}, the client ${listed(written)}`;
    });
  });
};

/**
 * Where the client counts the heads of each group, the Fixtures, the projectors or the gap columns otherwise than the
 * stage, or is built for another version of its API.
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
