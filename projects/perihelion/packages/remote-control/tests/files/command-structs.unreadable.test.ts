import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, Result } from 'effect';

import { type CppUnreadable, cppUnreadable } from '#tests/helpers/cpp-failures.ts';
import { COMMAND_STRUCTS_FILE } from '#tests/helpers/cpp-fields.ts';
import { type Change, changed, requireWholeDifferences } from '#tests/helpers/stage-drift.ts';
import { stageSources } from '#tests/helpers/stage-sources.ts';

/**
 * A change of the commands' structs into a shape the check does not read, and the failure it reads to.
 */
interface Unreadable {
  readonly change: Change;
  readonly failure: CppUnreadable;
}

/**
 * Changes of the commands' structs that the check cannot read: a function gone, a struct gone and a type it does not
 * know, which could hold a number.
 */
const UNREADABLE_STRUCTS: readonly Unreadable[] = [
  {
    change: {
      file: 'commandStructs',
      from: 'void SetLasers(',
      to: 'void ProgramLasers(',
    },
    failure: cppUnreadable({
      file: COMMAND_STRUCTS_FILE,
      found: 'no declaration of SetLasers with a Command',
      sought: 'the struct SetLasers takes',
    }),
  },
  {
    change: {
      file: 'commandStructs',
      from: 'struct PERIHELION_API FPerihelionLaserParameters',
      to: 'struct FPerihelionLaserParameters',
    },
    failure: cppUnreadable({
      file: COMMAND_STRUCTS_FILE,
      found: 'the type FPerihelionLaserParameters',
      sought: 'a number, a bool, a colour, an enum or a struct of the stage at SetLasers.Command.Lasers[].Parameters',
    }),
  },
  {
    change: {
      file: 'commandStructs',
      from: 'TOptional<double> Fill;',
      to: 'TOptional<FVector2D> Fill;',
    },
    failure: cppUnreadable({
      file: COMMAND_STRUCTS_FILE,
      found: 'the type FVector2D',
      sought: 'a number, a bool, a colour, an enum or a struct of the stage at SetLasers.Command.Lasers[].Parameters.Fill',
    }),
  },
];

layer(NodeServices.layer)('The drift check against command structs it cannot read', (it) => {
  it.effect('fails with CppUnreadable where a command’s function or struct is not found, or a field is of a type it does not know', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;

      const failures = Array.map(UNREADABLE_STRUCTS, ({ change }) => {
        return Result.flip(requireWholeDifferences(changed(sources, change)));
      });

      deepStrictEqual(
        failures,
        Array.map(UNREADABLE_STRUCTS, ({ failure }) => {
          return Result.succeed(failure);
        }),
      );
    });
  });
});
