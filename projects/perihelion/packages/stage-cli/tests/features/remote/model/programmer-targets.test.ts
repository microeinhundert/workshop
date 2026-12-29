import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { GapColumn, LaserIndex, Level, LineMetres, RailIndex, StrobeIndex, StrobeRow } from '@microeinhundert/perihelion-remote-control';
import { Option, Result } from 'effect';

import {
  type FixtureTarget,
  type LaserTarget,
  type PixelLineTarget,
  requireFixtureEntry,
  requireLaserEntry,
  requirePixelLineEntry,
  requireStrobeEntry,
  requireTrussesCommand,
  type StrobeTarget,
  type TrussTarget,
} from '#src/features/remote/model/programmer-targets.ts';
import { GapColumnMisplaced, ProgrammerTargetUnnamed, RailTravelRefused } from '#src/features/remote/model/remote-failures.ts';

/**
 * The flags of a `set-lasers` that names no projector.
 */
const NO_LASER: LaserTarget = {
  bank: Option.none(),
  gap: Option.none(),
  index: Option.none(),
};

/**
 * The flags of a `set-trusses` that name Rail 0.
 */
const RAIL_ZERO: TrussTarget = {
  flown: Option.none(),
  rail: Option.some(RailIndex.make(0)),
};

/**
 * The flags of a `set-fixtures` that names no Fixture.
 */
const NO_FIXTURE: FixtureTarget = {
  group: Option.none(),
  id: Option.none(),
  index: Option.none(),
};

/**
 * The flags of a `set-trusses` that names no truss.
 */
const NO_TRUSS: TrussTarget = {
  flown: Option.none(),
  rail: Option.none(),
};

/**
 * The flags of a `set-strobes` that name a strobe both by its index and by its row.
 */
const TWICE_NAMED_STROBE: StrobeTarget = {
  column: Option.none(),
  index: Option.some(StrobeIndex.make(3)),
  row: Option.some(StrobeRow.make(0)),
};

/**
 * The flags of a `set-pixel-lines` whose stretch lies between the middles of two tubes.
 */
const TUBELESS_STRETCH: PixelLineTarget = {
  from: Option.some(LineMetres.make(10.6)),
  line: Option.none(),
  to: Option.some(LineMetres.make(11.4)),
};

/**
 * What an entry programs where it programs no channel.
 */
const NO_PARAMETERS = {
  parameters: {},
};

describe('Programmer targets', () => {
  it('requireFixtureEntry fails with ProgrammerTargetUnnamed where the flags name no Fixture', () => {
    assertFailure(
      requireFixtureEntry(NO_FIXTURE, NO_PARAMETERS),
      ProgrammerTargetUnnamed.make({
        message: 'Name the Fixtures to program: --id <0 to 497> for one, or --group <group> for a whole group, with --index <n> for one of it',
      }),
    );
  });

  it('requireTrussesCommand fails with ProgrammerTargetUnnamed where the flags name no truss', () => {
    assertFailure(
      requireTrussesCommand(NO_TRUSS, {}),
      ProgrammerTargetUnnamed.make({
        message: 'Name the truss to program: --rail <0 to 6> or --flown <0 to 19>',
      }),
    );
  });

  it('requireTrussesCommand fails with RailTravelRefused where the flags give a Rail a travel', () => {
    assertFailure(
      requireTrussesCommand(RAIL_ZERO, {
        travel: Level.make(0.5),
      }),
      RailTravelRefused.make({
        message: 'A Rail stands on the deck and travels nowhere: --travel moves a Flown batten (--flown <0 to 19>)',
      }),
    );
  });

  it('requireLaserEntry names one projector by its index, or a bank and a gap column together', () => {
    assertSuccess(
      requireLaserEntry(
        {
          ...NO_LASER,
          index: Option.some(LaserIndex.make(25)),
        },
        NO_PARAMETERS,
      ),
      {
        index: LaserIndex.make(25),
        parameters: {},
      },
    );
    assertSuccess(
      requireLaserEntry(
        {
          ...NO_LASER,
          bank: Option.some('gaps'),
          gap: Option.some(GapColumn.make(9)),
        },
        NO_PARAMETERS,
      ),
      {
        bank: 'gaps',
        gap: GapColumn.make(9),
        parameters: {},
      },
    );
  });

  it('requireLaserEntry fails with ProgrammerTargetUnnamed where the flags name no projector, or one by its index beside a bank', () => {
    const message = 'Name the lasers to program: --index <0 to 25> for one projector, or --bank <bank> for a bank, --gap <0 to 9> for a gap column’s two, or both';

    assertFailure(
      requireLaserEntry(NO_LASER, NO_PARAMETERS),
      ProgrammerTargetUnnamed.make({
        message,
      }),
    );
    assertFailure(
      requireLaserEntry(
        {
          ...NO_LASER,
          bank: Option.some('low'),
          index: Option.some(LaserIndex.make(0)),
        },
        NO_PARAMETERS,
      ),
      ProgrammerTargetUnnamed.make({
        message,
      }),
    );
  });

  it('requireLaserEntry fails with GapColumnMisplaced, in the words of the flags, where they name a gap column in a bank that holds none', () => {
    assertFailure(
      requireLaserEntry(
        {
          ...NO_LASER,
          bank: Option.some('upper'),
          gap: Option.some(GapColumn.make(3)),
        },
        NO_PARAMETERS,
      ),
      GapColumnMisplaced.make({
        message: 'The gap columns’ projectors are in the bank gaps: give --gap 3 alone or with --bank gaps, not with --bank upper',
      }),
    );
  });

  it('each requirement builds a failure of its own for every call, so no failure carries the annotations of an earlier one', () => {
    const fixtures = requireFixtureEntry(NO_FIXTURE, NO_PARAMETERS).pipe(Result.flip, Result.getOrThrow);
    const fixturesAgain = requireFixtureEntry(NO_FIXTURE, NO_PARAMETERS).pipe(Result.flip, Result.getOrThrow);
    const truss = requireTrussesCommand(NO_TRUSS, {}).pipe(Result.flip, Result.getOrThrow);
    const trussAgain = requireTrussesCommand(NO_TRUSS, {}).pipe(Result.flip, Result.getOrThrow);

    const travel = requireTrussesCommand(RAIL_ZERO, {
      travel: Level.make(1),
    }).pipe(Result.flip, Result.getOrThrow);

    const travelAgain = requireTrussesCommand(RAIL_ZERO, {
      travel: Level.make(1),
    }).pipe(Result.flip, Result.getOrThrow);

    const laser = requireLaserEntry(NO_LASER, NO_PARAMETERS).pipe(Result.flip, Result.getOrThrow);
    const laserAgain = requireLaserEntry(NO_LASER, NO_PARAMETERS).pipe(Result.flip, Result.getOrThrow);
    const strobe = requireStrobeEntry(TWICE_NAMED_STROBE, {}).pipe(Result.flip, Result.getOrThrow);
    const strobeAgain = requireStrobeEntry(TWICE_NAMED_STROBE, {}).pipe(Result.flip, Result.getOrThrow);
    const stretch = requirePixelLineEntry(TUBELESS_STRETCH, {}).pipe(Result.flip, Result.getOrThrow);
    const stretchAgain = requirePixelLineEntry(TUBELESS_STRETCH, {}).pipe(Result.flip, Result.getOrThrow);

    assert.notStrictEqual(fixtures, fixturesAgain);
    assert.notStrictEqual(truss, trussAgain);
    assert.notStrictEqual(travel, travelAgain);
    assert.notStrictEqual(laser, laserAgain);
    assert.notStrictEqual(strobe, strobeAgain);
    assert.notStrictEqual(stretch, stretchAgain);
  });
});
