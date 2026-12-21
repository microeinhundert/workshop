import { Array, Option, pipe, Result } from 'effect';

import { LightColour } from '#src/shared/model/light-colour.ts';
import { requireDefinitions, resolverOf, type StageSources } from '#tests/helpers/cpp-constants.ts';
import { requireValue } from '#tests/helpers/cpp-expression.ts';
import { cppUnreadable } from '#tests/helpers/cpp-failures.ts';
import { groupsOf, requireBody } from '#tests/helpers/cpp-text.ts';
import { rangeOf, rangeWorded } from '#tests/helpers/wire-ranges.ts';

/**
 * The file that bounds a colour's channels, outside the ranges `CommandRanges.cpp` declares.
 */
const GUARD_FILE = 'RemoteControlGuard.cpp';

/**
 * The function of the guard that refuses a colour.
 */
const REFUSAL_OF_COLOR = 'TOptional<FString> RefusalOfColor(';

/**
 * The condition that bounds red, green and blue in `RefusalOfColor`, alpha left out: `!bIsAlpha && (Number < 0.0 ||
 * Number > 1.0)`.
 */
const COLOUR_BOUND = /!bIsAlpha && \(Number < (?<lowest>[^|)]+?) \|\| Number > (?<highest>[^)]+?)\)/gu;

/**
 * A channel of a colour by its name on the wire, and the schema the client checks it with on its type side: the wire
 * writes any finite number (`WireColour`) and `LightColour` bounds it.
 */
interface Channel {
  readonly name: string;
  readonly schema: typeof LightColour.fields.red;
}

/**
 * Red, green and blue, which the guard bounds (alpha it ignores, and the client always writes 1).
 */
const CHANNELS: readonly Channel[] = [
  {
    name: 'R',
    schema: LightColour.fields.red,
  },
  {
    name: 'G',
    schema: LightColour.fields.green,
  },
  {
    name: 'B',
    schema: LightColour.fields.blue,
  },
];

/**
 * The bound `RefusalOfColor` holds red, green and blue to, as written, failing where the guard bounds them no longer
 * there or otherwise (as once the bound moves into `CommandRanges.cpp`).
 */
const requireColourBound = (guard: string) => {
  return Result.flatMap(requireBody(GUARD_FILE, guard, REFUSAL_OF_COLOR), (body) => {
    return pipe(
      Array.head(groupsOf(body, COLOUR_BOUND)),
      Result.fromOption(() => {
        return cppUnreadable({
          file: GUARD_FILE,
          found: `${REFUSAL_OF_COLOR}…) without it`,
          sought: 'the bound of red, green and blue, !bIsAlpha && (Number < … || Number > …)',
        });
      }),
    );
  });
};

/**
 * Where the guard bounds a channel of every colour otherwise than the client does, each channel by its name on the
 * wire. The guard bounds a colour's channels in `RefusalOfColor` and the client in `LightColour` on its type side,
 * so neither side's declarations name them: the check reads both here.
 */
export const requireColourDifferences = (sources: StageSources) => {
  return Result.gen(function* () {
    const { highest = '', lowest = '' } = yield* requireColourBound(sources.guard);
    const resolve = resolverOf(yield* requireDefinitions(sources));

    const stage = yield* Result.all(
      Array.map([lowest, highest], (text) => {
        return requireValue(
          {
            file: GUARD_FILE,
            text,
          },
          resolve,
        );
      }),
    );

    const taken = Array.join(Array.map(stage, String), ' to ');

    return Array.filterMap(CHANNELS, ({ name, schema }) => {
      const written = rangeWorded(rangeOf(schema.ast.checks ?? []));

      return Result.liftPredicate(
        `${name} of every colour: the stage takes ${taken}, the client ${written}`,
        () => {
          return written !== taken;
        },
        Option.none,
      );
    });
  });
};
