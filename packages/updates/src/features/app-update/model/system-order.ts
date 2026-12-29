import { Array, Option, pipe, Result, Schema, SemVer, String } from 'effect';

import { SystemVersion } from '#src/features/version-list/model/mac-app.ts';

/**
 * How many parts the number of a macOS has at most, which is how many a {@link SemVer.SemVer} has.
 */
const SYSTEM_PARTS = 3;

/**
 * Reads the number of a macOS.
 */
const decodeSystem = Schema.decodeOption(SystemVersion);

/**
 * The number of a macOS as one that can be compared, with a zero for each part it leaves out: `13` is `13.0`. It is
 * none for a text that is no such number.
 */
const rankOf = (system: string) => {
  return pipe(
    decodeSystem(system),
    Option.map((known) => {
      return pipe(String.split(known, '.'), Array.pad(SYSTEM_PARTS, '0'), Array.join('.'));
    }),
    Option.flatMap((complete) => {
      return Result.getSuccess(SemVer.parse(complete));
    }),
  );
};

/**
 * Whether a macOS is at least the given one. None is where its number cannot be read: an app that may not open is not
 * put in the place of one that does.
 */
export const meetsSystem = (system: string, minimum: string) => {
  return Option.exists(Option.all([rankOf(system), rankOf(minimum)]), ([rank, minimumRank]) => {
    return SemVer.isGreaterThanOrEqualTo(rank, minimumRank);
  });
};
