import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, Result, String } from 'effect';

import { type CppUnreadable, cppUnreadable } from '#tests/helpers/cpp-failures.ts';
import { type Change, changed, requireCountDifferences, requireEnumDifferences, requireRangeDifferences } from '#tests/helpers/stage-drift.ts';
import { stageSources } from '#tests/helpers/stage-sources.ts';

/**
 * A change of the stage's C++ into a shape the check does not read, and the failure it reads to.
 */
interface Unreadable {
  readonly change: Change;
  readonly failure: CppUnreadable;
}

/**
 * The file of the guard's ranges.
 */
const GUARD = 'CommandRanges.cpp';

/**
 * The files the check reads constants from, as a failure lists them where it finds a name in none.
 */
const CONSTANT_FILES = 'Score.h, Backdrop.h, ShowFrame.h, CommandRanges.cpp, FixturePersonality.h';

/**
 * Changes of the guard's ranges and the constants they name that the check cannot read, one for each way it reads
 * them: a body, the moving head, a helper's parameter, a text of a path, each way an expression fails, and the bound
 * of a colour's channels moved out of `RefusalOfColor` or that function renamed.
 */
const UNREADABLE_RANGES: readonly Unreadable[] = [
  {
    change: {
      file: 'commandRanges',
      from: 'TArray<FDeclared> Declare()',
      to: 'TArray<FDeclared> Declared()',
    },
    failure: cppUnreadable({
      file: GUARD,
      found: 'no TArray<FDeclared> Declare()',
      sought: 'TArray<FDeclared> Declare() with its body in braces',
    }),
  },
  {
    change: {
      file: 'personality',
      from: 'inline constexpr FFixturePersonality Profile',
      to: 'inline constexpr FFixturePersonality Wash',
    },
    failure: cppUnreadable({
      file: 'FixturePersonality.h',
      found: 'no inline constexpr FFixturePersonality Profile',
      sought: 'inline constexpr FFixturePersonality Profile with its body in braces',
    }),
  },
  {
    change: {
      file: 'commandRanges',
      from: 'Personalities::Profile);',
      to: 'Personalities::Wash);',
    },
    failure: cppUnreadable({
      file: GUARD,
      found: 'Personalities::Wash as Head',
      sought: 'Personalities::Profile as Head, the one moving head the check reads',
    }),
  },
  {
    change: {
      file: 'commandRanges',
      from: 'const int32 Count',
      to: 'const float Count',
    },
    failure: cppUnreadable({
      file: GUARD,
      found: 'Count of type const float',
      sought: 'a helper parameter of type FString, FDeclared, FFixturePersonality or int32',
    }),
  },
  {
    change: {
      file: 'commandRanges',
      from: 'const FString Parameters = Path +',
      to: 'const FString Parameters = Root +',
    },
    failure: cppUnreadable({
      file: GUARD,
      found: 'no text local or loop of Root before it',
      sought: 'the text Root names in a path',
    }),
  },
  {
    change: {
      file: 'commandRanges',
      from: 'FastestTempo = 300.0',
      to: 'FastestTempo = SlowestTempo',
    },
    failure: cppUnreadable({
      file: GUARD,
      found: `no definition of it in ${CONSTANT_FILES}`,
      sought: 'the value of SlowestTempo',
    }),
  },
  {
    change: {
      file: 'commandRanges',
      from: 'FastestTempo = 300.0',
      to: 'FastestTempo = (300.0',
    },
    failure: cppUnreadable({
      file: GUARD,
      found: 'its end',
      sought: 'the closing bracket of (300.0',
    }),
  },
  {
    change: {
      file: 'commandRanges',
      from: 'FastestTempo = 300.0',
      to: 'FastestTempo = 300.0 *',
    },
    failure: cppUnreadable({
      file: GUARD,
      found: 'its end',
      sought: 'an operand in 300.0 *',
    }),
  },
  {
    change: {
      file: 'commandRanges',
      from: 'FastestTempo = 300.0',
      to: 'FastestTempo = 300.0 2.0',
    },
    failure: cppUnreadable({
      file: GUARD,
      found: '2.0 after its value',
      sought: '300.0 2.0 as one arithmetic expression',
    }),
  },
  {
    change: {
      file: 'guard',
      from: '!bIsAlpha && (Number < 0.0 || Number > 1.0)',
      to: '!bIsAlpha && !Ranges.Find(TEXT("Color")).Holds(Number)',
    },
    failure: cppUnreadable({
      file: 'RemoteControlGuard.cpp',
      found: 'TOptional<FString> RefusalOfColor(…) without it',
      sought: 'the bound of red, green and blue, !bIsAlpha && (Number < … || Number > …)',
    }),
  },
  {
    change: {
      file: 'guard',
      from: 'TOptional<FString> RefusalOfColor(',
      to: 'TOptional<FString> RefusalOfColour(',
    },
    failure: cppUnreadable({
      file: 'RemoteControlGuard.cpp',
      found: 'no TOptional<FString> RefusalOfColor(',
      sought: 'TOptional<FString> RefusalOfColor( with its body in braces',
    }),
  },
];

layer(NodeServices.layer)('The drift check against C++ it cannot read', (it) => {
  it.effect('fails with CppUnreadable, naming the file, what it looked for and what it found, for each way it reads the guard', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;

      const failures = Array.map(UNREADABLE_RANGES, ({ change }) => {
        return Result.flip(requireRangeDifferences(changed(sources, change)));
      });

      deepStrictEqual(
        failures,
        Array.map(UNREADABLE_RANGES, ({ failure }) => {
          return Result.succeed(failure);
        }),
      );
    });
  });

  it.effect('fails with CppUnreadable where a count the client keeps has no definition, in the file that names it or in none', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;

      const named = Result.flip(
        requireCountDifferences(
          changed(sources, {
            file: 'backdrop',
            from: 'int32 GapCount =',
            to: 'int32 GapTotal =',
          }),
        ),
      );

      const unnamed = Result.flip(
        requireCountDifferences(
          changed(sources, {
            file: 'showFrame',
            from: 'int32 FixtureCount =',
            to: 'int32 FixtureTotal =',
          }),
        ),
      );

      deepStrictEqual(
        [named, unnamed],
        [
          Result.succeed(
            cppUnreadable({
              file: 'Backdrop.h',
              found: `no definition of it in ${CONSTANT_FILES}`,
              sought: 'the value of GapCount',
            }),
          ),
          Result.succeed(
            cppUnreadable({
              file: "the stage's C++",
              found: `no definition of it in ${CONSTANT_FILES}`,
              sought: 'the value of FixtureCount',
            }),
          ),
        ],
      );
    });
  });

  it.effect('fails with CppUnreadable where an enum’s header holds no enum of its name, or its braces do not close', () => {
    return Effect.gen(function* () {
      const { headers } = yield* stageSources;

      const renamed = Array.map(headers, (header) => {
        return String.replace(header, 'enum class EPerihelionPrism', 'enum class EPerihelionLens');
      });

      const unclosed = Array.map(headers, (header) => {
        return String.replace(header, /\};\s*$/u, '');
      });

      deepStrictEqual(
        [Result.flip(requireEnumDifferences(renamed)), Result.flip(requireEnumDifferences(unclosed))],
        [
          Result.succeed(
            cppUnreadable({
              file: 'PerihelionPrism.h',
              found: 'no enum class EPerihelionPrism',
              sought: 'enum class EPerihelionPrism with its body in braces',
            }),
          ),
          Result.succeed(
            cppUnreadable({
              file: 'PerihelionFixtureGroup.h',
              found: 'enum class EPerihelionFixtureGroup with no braces that close after it',
              sought: 'enum class EPerihelionFixtureGroup with its body in braces',
            }),
          ),
        ],
      );
    });
  });
});
