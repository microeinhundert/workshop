import { Array, Function, Option, pipe, Record, String, Struct, Tuple } from 'effect';

import type { StageSources } from '#tests/helpers/cpp-constants.ts';
import { type Dictionary, groupsOf } from '#tests/helpers/cpp-text.ts';

/**
 * A row of a table of the stage's C++, by the enumerator it is for: each field it gives, as written.
 */
interface Row {
  readonly fields: Dictionary<string>;
  readonly name: string;
}

/**
 * What the stage's C++ gives for the members of one of its enums, by their names: a text for each field.
 */
export type Table = Dictionary<Dictionary<string>>;

/**
 * Pairs of a name and its text, read from the named groups `name` and `value` of each match of a pattern.
 */
const pairsOf = (text: string, pattern: RegExp): Dictionary<string> => {
  return Record.fromEntries(
    Array.map(groupsOf(text, pattern), ({ name = '', value = '' }) => {
      return [name, value];
    }),
  );
};

/**
 * The rows of the table for an enum in a text (`{.Kind = EScreenEffect::Twirl, .Amount = 90.0},`), in its order.
 */
const rowsOf = (text: string, enumName: string): readonly Row[] => {
  return Array.map(groupsOf(text, new RegExp(`\\{\\.\\w+ = ${enumName}::(?<name>\\w+)(?<fields>.*)\\},\\n`, 'gu')), ({ fields = '', name = '' }) => {
    return {
      fields: pairsOf(fields, /\.(?<name>\w+) = (?<value>FRange\{[^}]*\}|[\w.-]+)/gu),
      name,
    };
  });
};

/**
 * The values the plain members of a struct start with
 * (`double Wet = 1.0;`), each as written, a place at the centre as its two.
 */
const startsOf = (text: string, struct: string): Dictionary<string> => {
  const body = pipe(
    groupsOf(text, new RegExp(`struct ${struct}\\s*\\{(?<body>[\\s\\S]*?)\\n\\t\\};`, 'gu')),
    Array.head,
    Option.flatMapNullishOr((groups) => {
      return groups.body;
    }),
    Option.getOrElse(Function.constant('')),
    String.replace('FVector2D Position = FVector2D::ZeroVector;', 'double PositionAcross = 0.0;\ndouble PositionUp = 0.0;'),
  );

  return pairsOf(body, /^\s*\w+ (?<name>\w+) = (?:\w+::)?(?<value>[^;]+);/gmu);
};

/**
 * A value of the C++ as a request writes it: `4.0` as `4`, a word as it is.
 */
const plain = (value: string) => {
  return String.replace(value, /\.0$/u, '');
};

/**
 * What a layer starts with whatever its generator, by the stage's names of its fields:
 * its own, and those of its cycle, its place and how it shows a drawing.
 */
export const layerStarts = ({ screenContent, screenDrawingLook }: StageSources) => {
  return pipe(
    startsOf(screenContent, 'FScreenLayer'),
    Struct.assign(startsOf(screenContent, 'FScreenLayerCycle')),
    Struct.assign(startsOf(screenDrawingLook, 'FScreenLayerPlace')),
    Struct.assign(startsOf(screenDrawingLook, 'FScreenDrawingLook')),
    Record.map(plain),
  );
};

/**
 * What a layer of each generator takes for each field it leaves out: the
 * generator's own, and what a layer starts with where the generator gives none.
 */
export const generatorTable = (sources: StageSources): Table => {
  const starts = layerStarts(sources);

  return Record.fromEntries(
    Array.map(rowsOf(sources.screenDefaults, 'EScreenGenerator'), ({ fields, name }) => {
      return [name, Struct.assign(starts, Record.map(fields, plain))];
    }),
  );
};

/**
 * The ranges a table's constants name (`constexpr FRange Share{0.0, 1.0};`), as the table writes a range.
 */
const namedRanges = (text: string) => {
  return Record.map(pairsOf(text, /constexpr FRange (?<name>\w+)(?<value>\{[^}]*\});/gu), (range) => {
    return `FRange${range}`;
  });
};

/**
 * The field of an effect a field of the table of what each kind reads stands for (`bHasSeed` for `Seed`).
 */
const readField = (field: string) => {
  return String.replace(field, /^bHas/u, '');
};

/**
 * What an effect of each kind takes for each field it reads and a request leaves
 * out, the kinds and their fields in the order of the table of what they read.
 */
export const effectDefaults = ({ screenContent, screenDefaults, screenEffectFields }: StageSources): Table => {
  const starts = startsOf(screenContent, 'FScreenEffect');
  const given = rowsOf(screenDefaults, 'EScreenEffect');

  const kinds = Array.map(Array.zip(rowsOf(screenEffectFields, 'EScreenEffect'), given), ([{ fields, name }, row]) => {
    const values = Struct.assign(starts, row.fields);

    const read = Array.map(['Wet', ...Record.keys(fields)], (field) => {
      return Tuple.make(readField(field), plain(values[readField(field)] ?? ''));
    });

    return Tuple.make(name, Record.fromEntries(read));
  });

  return Record.fromEntries(kinds);
};

/**
 * The range of each field an effect's kind reads in a range of its own (`-720 to 720`).
 */
export const effectRanges = ({ screenEffectFields }: StageSources): Table => {
  const ranges = namedRanges(screenEffectFields);

  const kinds = Array.map(rowsOf(screenEffectFields, 'EScreenEffect'), ({ fields, name }) => {
    const own = Record.filter(fields, (_, field) => {
      return !String.startsWith(field, 'bHas');
    });

    const worded = Record.map(own, (value) => {
      return pipe(
        groupsOf(ranges[value] ?? value, /(?<end>-?[\d.]+)/gu),
        Array.map(({ end = '' }) => {
          return plain(end);
        }),
        Array.join(' to '),
      );
    });

    return Tuple.make(name, worded);
  });

  return Record.fromEntries(kinds);
};
