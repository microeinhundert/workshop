import { Array, Match, Option, pipe, Schema, String } from 'effect';

/**
 * How a pinned version is compared with the installed one:
 *
 * - `exact`: the same version.
 * - `prefix`: the pin or a version below it, so a pin `3.3` accepts `3.3.6` but not `3.30.1`.
 * - `major`: the same first number, so a pin `24` accepts `24.1.0`.
 */
export const VersionMatchSchema = Schema.Literals(['exact', 'major', 'prefix']);

/**
 * How a pinned version is compared with the installed one.
 */
export type VersionMatch = typeof VersionMatchSchema.Type;

/**
 * A version as a tool prints it: two or more dotted numbers, which leaves out a `v` before it and a patch level such as
 * Ruby's `p210` after it.
 */
const INSTALLED_VERSION = /\d+(?:\.\d+)+/u;

/**
 * A pinned version: one or more dotted numbers, so a pin file may name a major alone.
 */
const PINNED_VERSION = /\d+(?:\.\d+)*/u;

/**
 * The first match of a pattern in a text.
 */
const firstMatch = (pattern: RegExp) => {
  return (text: string) => {
    return pipe(Option.fromNullOr(pattern.exec(text)), Option.flatMap(Array.head));
  };
};

/**
 * The version a tool's version command printed: its first dotted version; none when it printed none.
 */
export const installedVersion: (output: string) => Option.Option<string> = firstMatch(INSTALLED_VERSION);

/**
 * The version a pin file or a configured pin names: its first run of dotted numbers, so whitespace, a `v` and a
 * `ruby-` before it are dropped; none for a pin that names no number, such as `lts/jod`, which nothing is compared with.
 */
export const pinnedVersion: (text: string) => Option.Option<string> = firstMatch(PINNED_VERSION);

/**
 * The first number of a version.
 */
const majorOf = (version: string) => {
  return pipe(version, String.split('.'), Array.headNonEmpty);
};

/**
 * Whether the installed version satisfies the pin under the given way of comparing them.
 */
export const versionMatches = (match: VersionMatch, installed: string, pin: string): boolean => {
  return Match.value(match).pipe(
    Match.when('exact', () => {
      return installed === pin;
    }),
    Match.when('prefix', () => {
      return installed === pin || pipe(installed, String.startsWith(`${pin}.`));
    }),
    Match.when('major', () => {
      return majorOf(installed) === majorOf(pin);
    }),
    Match.exhaustive,
  );
};
