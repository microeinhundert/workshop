import {
  type FixtureEntry,
  type FixtureGroup,
  type FixtureId,
  type FixtureIndex,
  type FlownIndex,
  type FlownParameters,
  type GapColumn,
  type LaserBank,
  type LaserEntry,
  type LaserIndex,
  type LineMetres,
  PixelLineEntry,
  type PixelLineIndex,
  type RailIndex,
  type StrobeColumn,
  type StrobeEntry,
  type StrobeIndex,
  type StrobeRow,
  type TrussesCommand,
} from '@microeinhundert/perihelion-remote-control';
import { Function, Option, Predicate, Record, Result, Schema } from 'effect';

import { GapColumnMisplaced, ProgrammerTargetUnnamed, RailTravelRefused } from '#src/features/remote/model/remote-failures.ts';

/**
 * The flags of `set-fixtures` that name the Fixtures to program.
 */
export interface FixtureTarget {
  readonly group: Option.Option<FixtureGroup>;
  readonly id: Option.Option<FixtureId>;
  readonly index: Option.Option<FixtureIndex>;
}

/**
 * The flags of `set-trusses` that name the truss to program.
 */
export interface TrussTarget {
  readonly flown: Option.Option<FlownIndex>;
  readonly rail: Option.Option<RailIndex>;
}

/**
 * The flags of `set-lasers` that name the projectors to program.
 */
export interface LaserTarget {
  readonly bank: Option.Option<LaserBank>;
  readonly gap: Option.Option<GapColumn>;
  readonly index: Option.Option<LaserIndex>;
}

/**
 * The flags of `set-strobes` that name the strobes to program.
 */
export interface StrobeTarget {
  readonly column: Option.Option<StrobeColumn>;
  readonly index: Option.Option<StrobeIndex>;
  readonly row: Option.Option<StrobeRow>;
}

/**
 * The flags of `set-pixel-lines` that name the stretch to program.
 */
export interface PixelLineTarget {
  readonly from: Option.Option<typeof LineMetres.Type>;
  readonly line: Option.Option<PixelLineIndex>;
  readonly to: Option.Option<typeof LineMetres.Type>;
}

/**
 * The field of an entry an option gives, none where it is none.
 */
export const fieldOf = <const Name extends string, Value>(name: Name, value: Option.Option<Value>) => {
  return Option.match(value, {
    onNone: Function.constant({}),
    onSome: (given) => {
      return Record.singleton(name, given);
    },
  });
};

/**
 * What an entry programs on what it names: the parameters, and the selection where one is given.
 */
export type Programmed<Entry extends FixtureEntry | LaserEntry> = Pick<Entry, 'parameters' | 'selection'>;

/**
 * The entry of `setFixtures` that programs the Fixtures the flags name with what is given: one by its id, one of a
 * group by its index, or a whole group. Fails with `ProgrammerTargetUnnamed` where the flags name none, or name one
 * both by its id and by its group, which the stage would settle by the id in silence.
 */
export const requireFixtureEntry = (target: FixtureTarget, programmed: Programmed<FixtureEntry>): Result.Result<FixtureEntry, ProgrammerTargetUnnamed> => {
  if (Option.isSome(target.id) && Option.isNone(target.group) && Option.isNone(target.index)) {
    return Result.succeed({
      id: target.id.value,
      ...programmed,
    });
  }

  if (Option.isSome(target.group) && Option.isNone(target.id)) {
    return Result.succeed({
      group: target.group.value,
      ...fieldOf('index', target.index),
      ...programmed,
    });
  }

  return Result.fail(
    ProgrammerTargetUnnamed.make({
      message: 'Name the Fixtures to program: --id <0 to 497> for one, or --group <group> for a whole group, with --index <n> for one of it',
    }),
  );
};

/**
 * The entry of `setLasers` that programs the projectors the flags name with what is given: one by its index, or every
 * projector of a bank, a gap column or both. Fails with `ProgrammerTargetUnnamed` where the flags name none, or name
 * one by its index beside a bank or a gap, which the stage would settle by the bank or the gap in silence, and with
 * `GapColumnMisplaced` where they name a gap column in another bank than `gaps`, which holds them all.
 */
export const requireLaserEntry = (target: LaserTarget, programmed: Programmed<LaserEntry>): Result.Result<LaserEntry, GapColumnMisplaced | ProgrammerTargetUnnamed> => {
  const isGrouped = Option.isSome(target.bank) || Option.isSome(target.gap);

  if (Option.isNone(target.index) && Option.isSome(target.gap) && Option.isSome(target.bank) && target.bank.value !== 'gaps') {
    return Result.fail(
      GapColumnMisplaced.make({
        message: `The gap columns’ projectors are in the bank gaps: give --gap ${target.gap.value} alone or with --bank gaps, not with --bank ${target.bank.value}`,
      }),
    );
  }

  if (Option.isSome(target.index) && !isGrouped) {
    return Result.succeed({
      index: target.index.value,
      ...programmed,
    });
  }

  if (Option.isNone(target.index) && isGrouped) {
    return Result.succeed({
      ...fieldOf('bank', target.bank),
      ...fieldOf('gap', target.gap),
      ...programmed,
    });
  }

  return Result.fail(
    ProgrammerTargetUnnamed.make({
      message: 'Name the lasers to program: --index <0 to 25> for one projector, or --bank <bank> for a bank, --gap <0 to 9> for a gap column’s two, or both',
    }),
  );
};

/**
 * The entry of `setStrobes` that programs the strobes the flags name with the parameters: one by its index, a row, a
 * column, the one where they cross, or the whole field where the flags name none. Fails with `ProgrammerTargetUnnamed`
 * where they name one by its index beside a row or a column, which the stage refuses.
 */
export const requireStrobeEntry = (target: StrobeTarget, parameters: StrobeEntry['parameters']): Result.Result<StrobeEntry, ProgrammerTargetUnnamed> => {
  const isPlaced = Option.isSome(target.row) || Option.isSome(target.column);

  if (Option.isSome(target.index) && isPlaced) {
    return Result.fail(
      ProgrammerTargetUnnamed.make({
        message: 'Name the strobes to program one way: --index <0 to 55> for one, --row <0 to 7> and --column <0 to 6> for a row, a column or the one where they cross, or none of them for the whole field',
      }),
    );
  }

  return Result.succeed({
    ...fieldOf('column', target.column),
    ...fieldOf('index', target.index),
    parameters,
    ...fieldOf('row', target.row),
  });
};

/**
 * Whether an entry of `setPixelLines` is one the stage takes.
 */
const isPixelLineEntry = Schema.is(PixelLineEntry);

/**
 * The entry of `setPixelLines` that programs the stretch the flags name with the parameters:
 * of one line, or of every line where they name none. Fails with `ProgrammerTargetUnnamed`
 * where the stretch holds the middle of no tube, which the stage refuses.
 */
export const requirePixelLineEntry = (target: PixelLineTarget, parameters: PixelLineEntry['parameters']): Result.Result<PixelLineEntry, ProgrammerTargetUnnamed> => {
  return Result.liftPredicate(
    {
      ...fieldOf('from', target.from),
      ...fieldOf('line', target.line),
      parameters,
      ...fieldOf('to', target.to),
    },
    isPixelLineEntry,
    () => {
      return ProgrammerTargetUnnamed.make({
        message: 'Name a stretch that holds a tube’s middle: the tubes are a metre long, their middles 0.5, 1.5 and on to 86.5 metres from the lines’ end over the stage, and --from <metres> and --to <metres> are its ends, both counted',
      });
    },
  );
};

/**
 * The command of `setTrusses` that programs one Rail, which stands on the deck, with the parameters given. Fails with
 * `RailTravelRefused` where they give a travel, which the stage refuses.
 */
const requireRailCommand = (index: RailIndex, parameters: FlownParameters): Result.Result<TrussesCommand, RailTravelRefused> => {
  if (Predicate.isNotUndefined(parameters.travel)) {
    return Result.fail(
      RailTravelRefused.make({
        message: 'A Rail stands on the deck and travels nowhere: --travel moves a Flown batten (--flown <0 to 19>)',
      }),
    );
  }

  return Result.succeed({
    flown: [],
    rails: [
      {
        index,
        parameters,
      },
    ],
  });
};

/**
 * The command of `setTrusses` that programs the Rail or the Flown batten the flags name with
 * the parameters. Fails with `ProgrammerTargetUnnamed` where the flags name neither or both,
 * and with `RailTravelRefused` where they give a Rail a travel, which the stage refuses.
 */
export const requireTrussesCommand = (target: TrussTarget, parameters: FlownParameters): Result.Result<TrussesCommand, ProgrammerTargetUnnamed | RailTravelRefused> => {
  if (Option.isSome(target.rail) && Option.isNone(target.flown)) {
    return requireRailCommand(target.rail.value, parameters);
  }

  if (Option.isSome(target.flown) && Option.isNone(target.rail)) {
    return Result.succeed({
      flown: [
        {
          index: target.flown.value,
          parameters,
        },
      ],
      rails: [],
    });
  }

  return Result.fail(
    ProgrammerTargetUnnamed.make({
      message: 'Name the truss to program: --rail <0 to 6> or --flown <0 to 19>',
    }),
  );
};
