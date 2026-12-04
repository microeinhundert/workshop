import { Array, Function, Match, Number, Option, Order, pipe, Schema, String } from 'effect';

/**
 * How a pinned version is compared with the installed one:
 *
 * - `exact`: the same version.
 * - `prefix`: the pin or a version below it, so a pin `3.3` accepts `3.3.6` but not `3.30.1`.
 * - `major`: the same first number, so a pin `24` accepts `24.1.0`.
 * - `atLeast`: the pin or a newer version of the same major, compared as semver (a prerelease is older than its release),
 *   so a pin `1.4.8` accepts `1.4.9` and `1.5.0` but not `1.4.7` or `2.0.0`.
 */
export const VersionMatchSchema = Schema.Literals(['atLeast', 'exact', 'major', 'prefix']);

/**
 * How a pinned version is compared with the installed one.
 */
export type VersionMatch = typeof VersionMatchSchema.Type;

/**
 * A version as a tool prints it: two or more dotted numbers and a semver prerelease tag after a `-`, which leaves out a
 * `v` before it and a patch level such as Ruby's `p210` after it.
 */
const INSTALLED_VERSION = /\d+(?:\.\d+)+(?:-[\dA-Za-z-]+(?:\.[\dA-Za-z-]+)*)?/u;

/**
 * A pinned version: one or more dotted numbers and a semver prerelease tag, so a pin file may name a major alone.
 */
const PINNED_VERSION = /\d+(?:\.\d+)*(?:-[\dA-Za-z-]+(?:\.[\dA-Za-z-]+)*)?/u;

/**
 * The first match of a pattern in a text.
 */
const firstMatch = (pattern: RegExp) => {
  return (text: string) => {
    return pipe(text, String.match(pattern), Option.flatMap(Array.head));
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
 * A version without its prerelease tag.
 */
const coreOf = (version: string) => {
  return pipe(version, String.split('-'), Array.headNonEmpty);
};

/**
 * The first number of a version.
 */
const majorOf = (version: string) => {
  return pipe(coreOf(version), String.split('.'), Array.headNonEmpty);
};

/**
 * The major, minor and patch numbers of a version, a missing one read as 0.
 */
const numbersOf = (version: string): readonly number[] => {
  const parts = pipe(
    coreOf(version),
    String.split('.'),
    Array.map((part) => {
      return Option.getOrElse(Number.parse(part), Function.constant(0));
    }),
  );

  return Array.makeBy(3, (index) => {
    return Option.getOrElse(Array.get(parts, index), Function.constant(0));
  });
};

/**
 * The text of a prerelease identifier that is only digits; none for any other.
 */
const DIGITS_ONLY = firstMatch(/^\d+$/u);

/**
 * The value of a prerelease identifier that is only digits; none for any other.
 */
const numericIdentifier = (identifier: string) => {
  return Option.flatMap(DIGITS_ONLY(identifier), Number.parse);
};

/**
 * The order of two prerelease identifiers: digits by value and below letters, letters as text.
 */
const identifierOrder: Order.Order<string> = Order.make((self, that) => {
  const numbers = Option.all({
    self: numericIdentifier(self),
    that: numericIdentifier(that),
  });

  if (Option.isSome(numbers)) {
    return Order.Number(numbers.value.self, numbers.value.that);
  }

  if (Option.isSome(numericIdentifier(self))) {
    return -1;
  }

  if (Option.isSome(numericIdentifier(that))) {
    return 1;
  }

  return Order.String(self, that);
});

/**
 * The order of two lists of prerelease identifiers, identifier by identifier, a longer list above its own prefix.
 */
const identifiersOrder = Order.Array(identifierOrder);

/**
 * The prerelease tag of a version as its identifiers; none for a release.
 */
const prereleaseOf = (version: string): Option.Option<readonly string[]> => {
  return pipe(
    version,
    String.indexOf('-'),
    Option.map((index) => {
      return pipe(version, String.slice(index + 1), String.split('.'));
    }),
  );
};

/**
 * The order of two prerelease tags: a release is above its prereleases, and tags compare identifier by identifier, a
 * longer tag above its own prefix.
 */
const prereleaseOrder: Order.Order<Option.Option<readonly string[]>> = Order.make((self, that) => {
  if (Option.isNone(self) || Option.isNone(that)) {
    return Order.Boolean(Option.isNone(self), Option.isNone(that));
  }

  return identifiersOrder(self.value, that.value);
});

/**
 * The order of two versions as semver orders them.
 */
const versionOrder: Order.Order<string> = Order.combine(Order.mapInput(Order.Array(Order.Number), numbersOf), Order.mapInput(prereleaseOrder, prereleaseOf));

/**
 * How an installed version stands to its pin: the `same`, `newer` (which `atLeast` accepts with a note) or `different`
 * (which is a mismatch).
 */
export type VersionVerdict = 'different' | 'newer' | 'same';

/**
 * How an installed version stands to its pin under `atLeast`: another major or an older version differs, the pin itself
 * is the same, a newer one of the same major is newer.
 */
const atLeastVerdict = (installed: string, pin: string): VersionVerdict => {
  const order = versionOrder(installed, pin);

  if (majorOf(installed) !== majorOf(pin) || order < 0) {
    return 'different';
  }

  if (order === 0) {
    return 'same';
  }

  return 'newer';
};

/**
 * The verdict of a comparison that is either the same or different.
 */
const sameWhen = (matches: boolean): VersionVerdict => {
  if (matches) {
    return 'same';
  }

  return 'different';
};

/**
 * Whether the installed version is older than the pin or of another major, newer, or the same, under the given way of
 * comparing them.
 */
export const versionVerdict = (match: VersionMatch, installed: string, pin: string): VersionVerdict => {
  return Match.value(match).pipe(
    Match.when('exact', () => {
      return sameWhen(coreOf(installed) === coreOf(pin));
    }),
    Match.when('prefix', () => {
      return sameWhen(coreOf(installed) === coreOf(pin) || pipe(coreOf(installed), String.startsWith(`${coreOf(pin)}.`)));
    }),
    Match.when('major', () => {
      return sameWhen(majorOf(installed) === majorOf(pin));
    }),
    Match.when('atLeast', () => {
      return atLeastVerdict(installed, pin);
    }),
    Match.exhaustive,
  );
};

/**
 * Whether the installed version satisfies the pin under the given way of comparing them.
 */
export const versionMatches = (match: VersionMatch, installed: string, pin: string): boolean => {
  return versionVerdict(match, installed, pin) !== 'different';
};
