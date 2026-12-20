import type { FixtureEntry, FixtureGroup, FixtureId, FixtureIndex, FlownIndex, RailIndex, TrussesCommand, TrussParameters } from '@microeinhundert/perihelion-remote-control';
import { Function, Option, Result } from 'effect';

import { ProgrammerTargetUnnamed } from '#src/shared/model/stage-failures.ts';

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
 * The failure of a `set-fixtures` that names no Fixture, or names them twice.
 */
const fixturesUnnamed = ProgrammerTargetUnnamed.make({
  message: 'Name the Fixtures to program: --id <0 to 383> for one, or --group <group> for a whole group, with --index <n> for one of it',
});

/**
 * The failure of a `set-trusses` that names no truss, or two.
 */
const trussUnnamed = ProgrammerTargetUnnamed.make({
  message: 'Name the truss to program: --rail <0 to 6> or --flown <0 to 19>',
});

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
      ...Option.match(target.index, {
        onNone: Function.constant({}),
        onSome: (index) => {
          return {
            index,
          };
        },
      }),
      parameters,
    });
  }

  return Result.fail(fixturesUnnamed);
};

/**
 * The command of `setTrusses` that programs the Rail or the Flown batten the flags name with the parameters. Fails
 * with `ProgrammerTargetUnnamed` where the flags name neither or both.
 */
export const requireTrussesCommand = (target: TrussTarget, parameters: TrussParameters): Result.Result<TrussesCommand, ProgrammerTargetUnnamed> => {
  if (Option.isSome(target.rail) && Option.isNone(target.flown)) {
    return Result.succeed({
      flown: [],
      rails: [
        {
          index: target.rail.value,
          parameters,
        },
      ],
    });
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

  return Result.fail(trussUnnamed);
};
