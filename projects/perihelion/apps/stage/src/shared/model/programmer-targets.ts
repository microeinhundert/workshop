import type { FixtureEntry, FixtureGroup, FixtureId, FixtureIndex, FlownIndex, FlownParameters, GapColumn, LaserBank, LaserEntry, LaserIndex, RailIndex, TrussesCommand } from '@microeinhundert/perihelion-remote-control';
import { Function, Option, Predicate, Record, Result } from 'effect';

import { GapColumnMisplaced, ProgrammerTargetUnnamed, RailTravelRefused } from '#src/shared/model/stage-failures.ts';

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
 * The field of an entry an option gives, none where it is none.
 */
const fieldOf = <const Name extends string, Value>(name: Name, value: Option.Option<Value>) => {
  return Option.match(value, {
    onNone: Function.constant({}),
    onSome: (given) => {
      return Record.singleton(name, given);
    },
  });
};

/**
 * The entry of `setFixtures` that programs the Fixtures the flags name with the parameters: one by its id, one of a
 * group by its index, or a whole group. Fails with `ProgrammerTargetUnnamed` where the flags name none, or name one
 * both by its id and by its group, which the stage would settle by the id in silence.
 */
export const requireFixtureEntry = (target: FixtureTarget, parameters: FixtureEntry['parameters']): Result.Result<FixtureEntry, ProgrammerTargetUnnamed> => {
  if (Option.isSome(target.id) && Option.isNone(target.group) && Option.isNone(target.index)) {
    return Result.succeed({
      id: target.id.value,
      parameters,
    });
  }

  if (Option.isSome(target.group) && Option.isNone(target.id)) {
    return Result.succeed({
      group: target.group.value,
      ...fieldOf('index', target.index),
      parameters,
    });
  }

  return Result.fail(
    ProgrammerTargetUnnamed.make({
      message: 'Name the Fixtures to program: --id <0 to 497> for one, or --group <group> for a whole group, with --index <n> for one of it',
    }),
  );
};

/**
 * The entry of `setLasers` that programs the projectors the flags name with the parameters: one by its index, or every
 * projector of a bank, a gap column or both. Fails with `ProgrammerTargetUnnamed` where the flags name none, or name
 * one by its index beside a bank or a gap, which the stage would settle by the bank or the gap in silence, and with
 * `GapColumnMisplaced` where they name a gap column in another bank than `gaps`, which holds them all.
 */
export const requireLaserEntry = (target: LaserTarget, parameters: LaserEntry['parameters']): Result.Result<LaserEntry, GapColumnMisplaced | ProgrammerTargetUnnamed> => {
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
      parameters,
    });
  }

  if (Option.isNone(target.index) && isGrouped) {
    return Result.succeed({
      ...fieldOf('bank', target.bank),
      ...fieldOf('gap', target.gap),
      parameters,
    });
  }

  return Result.fail(
    ProgrammerTargetUnnamed.make({
      message: 'Name the lasers to program: --index <0 to 25> for one projector, or --bank <bank> for a bank, --gap <0 to 9> for a gap column’s two, or both',
    }),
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
 * The command of `setTrusses` that programs the Rail or the Flown batten the flags name with the parameters. Fails
 * with `ProgrammerTargetUnnamed` where the flags name neither or both, and with `RailTravelRefused` where they give a
 * Rail a travel, which the stage refuses.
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
