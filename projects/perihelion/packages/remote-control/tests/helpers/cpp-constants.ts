import { Array, Function, Option, pipe, Record, Result, String, Struct } from 'effect';

import { type Expression, requireValue, type Resolve } from '#tests/helpers/cpp-expression.ts';
import { type CppUnreadable, cppUnreadable } from '#tests/helpers/cpp-failures.ts';
import { type Dictionary, groupsOf, partsOf, requireBody } from '#tests/helpers/cpp-text.ts';

/**
 * The texts of the stage's C++ the check reads: the guard's ranges, the headers whose constants they name, the
 * commands' structs, and the tables of what the screens' generators and effects take.
 */
export interface StageSources {
  readonly backdrop: string;
  readonly colourPresets: string;
  readonly commandRanges: string;
  /**
   * The headers of the stage actor and of its commands' structs, as one text.
   */
  readonly commandStructs: string;
  readonly flash: string;
  readonly laserBeams: string;
  readonly laserPersonality: string;
  readonly names: string;
  readonly opening: string;
  readonly personality: string;
  readonly score: string;
  readonly scoreLimits: string;
  readonly screenContent: string;
  readonly screenDefaults: string;
  readonly screenDrawingLook: string;
  readonly screenDrawings: string;
  readonly screenEffects: string;
  readonly screenLimits: string;
  readonly screenPanels: string;
  readonly screenPresets: string;
  readonly showFrame: string;
  readonly showLimits: string;
  readonly spreadLimits: string;
  readonly stageActor: string;
  readonly svgLimits: string;
  readonly wallNames: string;
}

/**
 * The file of the guard's ranges, as a failure to read it names it.
 */
export const COMMAND_RANGES_FILE = 'CommandRanges.cpp';

/**
 * The file of the moving head the guard ranges a head's channels by.
 */
const PERSONALITY_FILE = 'FixturePersonality.h';

/**
 * The file of the laser projector the guard ranges a laser's figure by.
 */
const LASER_PERSONALITY_FILE = 'LaserPersonality.h';

/**
 * A file of the stage's C++ the check reads its constants from, by its name and the source that holds its text, and the
 * class or namespace its constants belong to where another file has constants of the same names.
 */
interface SourceFile {
  readonly file: string;
  readonly owner?: 'WallNames::' | `F${string}::`;
  readonly source: keyof StageSources;
}

/**
 * The files the check reads constants from, a later one winning on a shared name.
 */
const SOURCE_FILES: readonly SourceFile[] = [
  { file: 'Opening.h', source: 'opening' },
  { file: 'WallNames.h', owner: 'WallNames::', source: 'wallNames' },
  { file: 'SvgLimits.h', source: 'svgLimits' },
  { file: 'ScreenDrawings.h', source: 'screenDrawings' },
  { file: 'Score.h', source: 'score' },
  { file: 'ScoreLimits.h', source: 'scoreLimits' },
  { file: 'ShowLimits.h', source: 'showLimits' },
  { file: 'Backdrop.h', source: 'backdrop' },
  { file: 'ShowFrame.h', source: 'showFrame' },
  { file: 'Flash.h', source: 'flash' },
  { file: 'PerihelionStage.h', source: 'stageActor' },
  { file: 'LaserBeams.h', source: 'laserBeams' },
  { file: 'ScreenLimits.h', source: 'screenLimits' },
  { file: 'ScreenPanels.h', source: 'screenPanels' },
  { file: 'Names.h', source: 'names' },
  { file: 'SpreadLimits.h', source: 'spreadLimits' },
  { file: 'ColorPresets.h', owner: 'FColorPresets::', source: 'colourPresets' },
  { file: 'ScreenPresets.h', owner: 'FScreenPresets::', source: 'screenPresets' },
  {
    file: LASER_PERSONALITY_FILE,
    source: 'laserPersonality',
  },
  {
    file: COMMAND_RANGES_FILE,
    source: 'commandRanges',
  },
  {
    file: PERSONALITY_FILE,
    source: 'personality',
  },
];

/**
 * The files the check reads constants from, as a failure names them where it finds a name in none.
 */
const CONSTANT_FILES = Array.join(
  Array.map(SOURCE_FILES, ({ file }) => {
    return file;
  }),
  ', ',
);

/**
 * A constant array's items as written, and the file that holds it.
 */
interface ArrayDefinition {
  readonly file: string;
  readonly items: readonly string[];
}

/**
 * What the C++ defines, as written, each with the file that defines it.
 */
export interface Definitions {
  /**
   * Each constant array, by its bare name.
   */
  readonly arrays: Dictionary<ArrayDefinition>;
  /**
   * Each other name's expression: a constant by its bare name, the moving head's values as `Head.<field>`,
   * `Head.<method>()`, `Head.<array>.Num()` and `Speeds.<rotation>.Speed`.
   */
  readonly names: Dictionary<Expression>;
}

/**
 * Constants the check does not compute, each with its value: lambdas that do more than add an array up.
 */
const PINNED = {
  // A loop over `Backdrop::ColumnPlaces`, the places of each gap column's shelves.
  ColumnHeadCount: '114',
  // The largest of `FixtureGroupSizes`, which is the gap columns'.
  LargestGroup: '114',
};

/**
 * The expressions of a dictionary, each as the file given holds it.
 */
export const heldIn = (file: string, texts: Dictionary<string>) => {
  return Record.map(texts, (text): Expression => {
    return {
      file,
      text,
    };
  });
};

/**
 * Pairs of a name and its text, read from the named groups `name` and `value` of each match of a pattern.
 */
const pairsOf = (text: string, pattern: RegExp, prefix = ''): Dictionary<string> => {
  return Record.fromEntries(
    Array.map(groupsOf(text, pattern), ({ name = '', value = '' }) => {
      return [String.concat(prefix, name), String.trim(value)];
    }),
  );
};

/**
 * The dictionaries merged, a later one winning on a shared name.
 */
const merged = <Value>(dictionaries: readonly Dictionary<Value>[]): Dictionary<Value> => {
  return Record.fromEntries(Array.flatMap(dictionaries, Record.toEntries));
};

/**
 * The constant arrays of a C++ text by their bare names, each item as written.
 */
const arraysOf = (text: string) => {
  return Record.map(pairsOf(text, /constexpr\s+[\w:*& ]+?\s(?<name>\w+)\[[^\]]*\]\s*=\s*\{(?<value>[\s\S]*?)\};/gu), partsOf);
};

/**
 * The scalar constants of a C++ text by their bare names, a lambda left out.
 */
const scalarsOf = (text: string) => {
  return pairsOf(text, /constexpr\s+(?:double|float|int32|uint32)\s+(?<name>\w+)\s*=\s*(?<value>[^;[]+);/gu);
};

/**
 * The constants of a C++ text that a lambda sums over an array (`FixtureCount`), each as the sum of the array's items.
 */
const sumsOf = (text: string, arrays: Dictionary<ArrayDefinition>) => {
  const summed = pairsOf(text, /constexpr\s+int32\s+(?<name>\w+)\s*=\s*\[\]\s*\{\s*int32\s+\w+\s*=\s*0;\s*for\s*\(const int32 \w+ : (?<value>\w+)\)/gu);

  return Record.map(summed, (array) => {
    return pipe(
      arrays[array]?.items ?? ['NaN'],
      Array.map((item) => {
        return `(${item})`;
      }),
      Array.join(' + '),
    );
  });
};

/**
 * The values of `Personalities::Profile`, the moving head the guard ranges a head's channels by, from
 * `FixturePersonality.h`: its numbers, the lengths of the arrays it names, its computed values and its speeds.
 */
const requireHead = (text: string, arrays: Dictionary<ArrayDefinition>) => {
  return Result.map(requireBody(PERSONALITY_FILE, text, 'inline constexpr FFixturePersonality Profile'), (profile) => {
    const fields = String.slice(profile, 0, Option.getOrElse(String.indexOf(profile, '.Speeds ='), Function.constant(profile.length)));

    const lengths = Record.map(pairsOf(fields, /\.(?<name>\w+)\s*=\s*(?<value>[A-Za-z_]\w*)\s*,/gu), (array) => {
      return `${(arrays[array]?.items ?? []).length}`;
    });

    const methods = Record.map(pairsOf(text, /double (?<name>\w+\(\)) const\s*\{\s*return (?<value>[^;]+);\s*\}/gu, 'Head.'), (value) => {
      return String.replace(value, /\b(?=[A-Z])/gu, 'Head.');
    });

    const speeds = pairsOf(profile, /\.(?<name>\w+)\s*=\s*\{\s*\.Speed\s*=\s*(?<value>-?[\d.]+)/gu);

    return merged([
      pairsOf(fields, /\.(?<name>\w+)\s*=\s*(?<value>-?[\d.]+)\s*,/gu, 'Head.'),
      Record.mapKeys(lengths, (name) => {
        return `Head.${name}.Num()`;
      }),
      methods,
      Record.mapKeys(speeds, (name) => {
        return `Speeds.${name}.Speed`;
      }),
    ]);
  });
};

/**
 * The numbers of `LaserPersonalities::ShowLaser`, the laser projector
 * the guard ranges a laser's figure by, from `LaserPersonality.h`.
 */
const requireLaser = (text: string) => {
  return Result.map(requireBody(LASER_PERSONALITY_FILE, text, 'inline constexpr FLaserPersonality ShowLaser'), (laser) => {
    return pairsOf(laser, /\.(?<name>\w+)\s*=\s*(?<value>-?[\d.]+)\s*,/gu, 'ShowLaser.');
  });
};

/**
 * Everything the stage's C++ defines that the guard's ranges name,
 * failing where the moving head or the laser projector is not found.
 */
export const requireDefinitions = (sources: StageSources) => {
  const arrays = merged(
    Array.map(SOURCE_FILES, ({ file, source }) => {
      return Record.map(arraysOf(sources[source]), (items): ArrayDefinition => {
        return {
          file,
          items,
        };
      });
    }),
  );

  return Result.map(Result.all([requireHead(sources.personality, arrays), requireLaser(sources.laserPersonality)]), ([head, laser]): Definitions => {
    const defined = Array.map(SOURCE_FILES, ({ file, owner = '', source }) => {
      const texts = Struct.assign(scalarsOf(sources[source]), sumsOf(sources[source], arrays));

      return heldIn(
        file,
        Record.mapKeys(texts, (name) => {
          return String.concat(owner, name);
        }),
      );
    });

    return {
      arrays,
      names: merged([...defined, heldIn('Backdrop.h', PINNED), heldIn(PERSONALITY_FILE, head), heldIn(LASER_PERSONALITY_FILE, laser)]),
    };
  });
};

/**
 * The name as the check looks it up: without the namespaces before it (`Score::LoopSeconds` is `LoopSeconds`).
 */
const bareName = (name: string) => {
  return String.replace(name, /^(?:\w+::)+/u, '');
};

/**
 * The value of a name by its definition, the names it holds resolved in turn.
 */
const requireResolved = (name: string, file: string, names: Dictionary<Expression>): Result.Result<number, CppUnreadable> => {
  return pipe(
    Result.fromNullishOr(names[name] ?? names[bareName(name)], () => {
      return cppUnreadable({
        file,
        found: `no definition of it in ${CONSTANT_FILES}`,
        sought: `the value of ${name}`,
      });
    }),
    Result.flatMap((expression) => {
      return requireValue(expression, (inner, innerFile) => {
        return requireResolved(inner, innerFile, names);
      });
    }),
  );
};

/**
 * Resolves a name by its definition, the bindings of a function of
 * `CommandRanges.cpp` (a truss's `Count`) before the definitions.
 */
export const resolverOf = (definitions: Definitions, bindings: Dictionary<string> = {}): Resolve => {
  const names = Struct.assign(definitions.names, heldIn(COMMAND_RANGES_FILE, bindings));

  return (name, file) => {
    return requireResolved(name, file, names);
  };
};

/**
 * The value of a constant of the stage's C++ by its name (`FixtureCount`, `Backdrop::GapCount`), or of each item of a
 * constant array (`FixtureGroupSizes`), as a count of the client names it.
 */
export const requireConstant = (definitions: Definitions, name: string) => {
  const resolve = resolverOf(definitions);

  return Option.match(Record.get(definitions.arrays, bareName(name)), {
    onNone: () => {
      return Result.map(resolve(name, "the stage's C++"), Array.of);
    },
    onSome: ({ file, items }) => {
      return Result.all(
        Array.map(items, (text) => {
          return requireValue(
            {
              file,
              text,
            },
            resolve,
          );
        }),
      );
    },
  });
};
