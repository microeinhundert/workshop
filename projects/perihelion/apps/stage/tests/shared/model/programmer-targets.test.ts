import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { Option, Result } from 'effect';

import { type FixtureTarget, requireFixtureEntry, requireTrussesCommand, type TrussTarget } from '#src/shared/model/programmer-targets.ts';
import { ProgrammerTargetUnnamed } from '#src/shared/model/stage-failures.ts';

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

describe('Programmer targets', () => {
  it('requireFixtureEntry fails with ProgrammerTargetUnnamed where the flags name no Fixture', () => {
    assertFailure(
      requireFixtureEntry(NO_FIXTURE, {}),
      ProgrammerTargetUnnamed.make({
        message: 'Name the Fixtures to program: --id <0 to 383> for one, or --group <group> for a whole group, with --index <n> for one of it',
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

  it('requireFixtureEntry and requireTrussesCommand build a failure of their own for every call, so no failure carries the annotations of an earlier one', () => {
    const fixtures = requireFixtureEntry(NO_FIXTURE, {}).pipe(Result.flip, Result.getOrThrow);
    const fixturesAgain = requireFixtureEntry(NO_FIXTURE, {}).pipe(Result.flip, Result.getOrThrow);
    const truss = requireTrussesCommand(NO_TRUSS, {}).pipe(Result.flip, Result.getOrThrow);
    const trussAgain = requireTrussesCommand(NO_TRUSS, {}).pipe(Result.flip, Result.getOrThrow);

    assert.notStrictEqual(fixtures, fixturesAgain);
    assert.notStrictEqual(truss, trussAgain);
  });
});
