import { Array, Function, Number, Option, Order, pipe, Predicate, Result, String } from 'effect';

import type { CoveredRelease } from '#src/shared/model/covered-release.ts';
import { pinnedInstalls } from '#src/shared/model/install-commands.ts';

/**
 * A version as its numbers.
 */
type VersionNumbers = readonly number[];

/**
 * A version a text names for a package, as written, and how it is read: the
 * operator before it (`^`, `~` or none) and the numbers it gives, one to three.
 */
interface VersionMention {
  readonly numbers: readonly number[];
  readonly operator: string;
  readonly written: string;
}

/**
 * The numbers of a version or a range's version (`1`, `1.4`, `1.4.2`), none
 * for one with a prerelease part, build metadata or anything but numbers.
 */
const numbersOf = (version: string): Option.Option<readonly number[]> => {
  if (!/^\d+(?:\.\d+){0,2}$/u.test(version)) {
    return Option.none();
  }

  return pipe(version, String.split('.'), Array.map(Number.parse), Option.all);
};

/**
 * The version a mention gives, read: its operator and numbers. A dist-tag, a `*` or a range of another form is none,
 * since it names no version; a version with a prerelease part keeps no numbers, so it never agrees.
 */
const mentionOf = (written: string, spec: string): Option.Option<VersionMention> => {
  const match = /^(?<operator>[\^~]?)v?(?<version>\d\S*)$/u.exec(spec);

  if (Predicate.isUndefined(match?.groups)) {
    return Option.none();
  }

  const { operator = '', version = '' } = match.groups;

  return Option.some({
    numbers: Option.getOrElse(numbersOf(version), Function.constant([])),
    operator,
    written,
  });
};

/**
 * The order of versions by their numbers.
 */
const VERSION_ORDER = Array.makeOrder(Order.Number);

/**
 * The numbers of a version, the missing ones as 0, three in all.
 */
const paddedNumbers = (numbers: readonly number[]): VersionNumbers => {
  return Array.take(Array.appendAll(numbers, [0, 0, 0]), 3);
};

/**
 * Whether the numbers `given` are where `covered` starts.
 */
const startsWithNumbers = (covered: VersionNumbers, given: readonly number[]) => {
  return Array.every(given, (number, index) => {
    return Option.contains(Array.get(covered, index), number);
  });
};

/**
 * Whether a caret or tilde range takes the covered version: the numbers it keeps fixed (the major, or below 1.0.0 the
 * minor, for a caret; the major and minor for a tilde) are the same, and the covered version is not below it.
 */
const rangeTakes = (covered: VersionNumbers, numbers: readonly number[], operator: string) => {
  const kept = operator === '~' || Option.contains(Array.head(numbers), 0) ? 2 : 1;
  const notBelow = VERSION_ORDER(covered, paddedNumbers(numbers)) >= 0;

  return startsWithNumbers(covered, Array.take(numbers, kept)) && notBelow;
};

/**
 * Whether a version mention takes the covered version: an exact or partial version where it is where the covered one
 * starts, a range where it takes it. A version with no numbers (a prerelease) never does.
 */
const takesCovered = (covered: VersionNumbers, { numbers, operator }: VersionMention) => {
  if (Array.isReadonlyArrayEmpty(numbers)) {
    return false;
  }

  if (!String.isEmpty(operator)) {
    return rangeTakes(covered, numbers, operator);
  }

  return startsWithNumbers(covered, numbers);
};

/**
 * Every version of the package a text names, in its order: in a specifier (`npm install <package>@1.4.2`,
 * `npx <package>@1`) and in a dependency of a manifest (`"<package>": "^1.4.0"`).
 */
const mentionsOf = (text: string, name: string): readonly VersionMention[] => {
  const escapedName = RegExp.escape(name);
  const pattern = new RegExp(`(?<![\\w@/.-])${escapedName}@(?<specifier>[^\\s\`"')\\]]+)|"${escapedName}":\\s*"(?<dependency>[^"]*)"`, 'gu');
  const matches = pipe(text, String.matchAll(pattern), Array.fromIterable);

  return Array.flatMap(matches, ({ groups = {} }) => {
    const { dependency = '', specifier } = groups;

    if (Predicate.isNotUndefined(specifier)) {
      return Option.toArray(mentionOf(`${name}@${specifier}`, specifier));
    }

    return Option.toArray(mentionOf(`"${name}": "${dependency}"`, dependency));
  });
};

/**
 * Every line with an install command of the package that does not name the covered
 * version exactly, one problem each: the lines a release's stamp would change.
 */
const unpinnedInstalls = (text: string, covered: CoveredRelease) => {
  return Array.filterMap(String.split(text, '\n'), (line) => {
    if (pinnedInstalls(line, covered) === line) {
      return Result.failVoid;
    }

    return Result.succeed(`${String.trim(line)} installs ${covered.package} without naming the ${covered.version} the docs describe`);
  });
};

/**
 * What a text names of other versions than the covered one: a command run with `npx` or a dependency that would get
 * another version. A dist-tag (`@next`) or a range that takes the covered version passes.
 */
const otherVersions = (text: string, covered: CoveredRelease): readonly string[] => {
  return Option.match(numbersOf(covered.version), {
    onNone: () => {
      return [`the docs describe ${covered.package}@${covered.version}, which is no release`];
    },
    onSome: (numbers) => {
      const coveredNumbers = paddedNumbers(numbers);

      return Array.filterMap(mentionsOf(text, covered.package), (mention) => {
        if (takesCovered(coveredNumbers, mention)) {
          return Result.failVoid;
        }

        return Result.succeed(`${mention.written} names a version other than the ${covered.version} the docs describe`);
      });
    },
  });
};

/**
 * What a text of the docs says of the documented package that the covered release is not: each
 * install command that does not name exactly the version the docs describe (none, a range or a
 * dist-tag included), and each command run with `npx` or dependency that would get another version.
 */
export const versionMentions = (text: string, covered: CoveredRelease): readonly string[] => {
  return [...unpinnedInstalls(text, covered), ...otherVersions(text, covered)];
};
