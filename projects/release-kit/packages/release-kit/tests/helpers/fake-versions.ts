import { Array, Function, Match, Number, Option, pipe, String } from 'effect';

import type { VersionBump } from '#src/shared/model/changeset.ts';

/**
 * A bump that changes a version.
 */
export type Bump = VersionBump['type'];

/**
 * The bumps, smallest first.
 */
const BUMPS: readonly Bump[] = ['patch', 'minor', 'major'];

/**
 * A bump's rank among {@link BUMPS}.
 */
const rank = (bump: Bump) => {
  return Option.getOrElse(
    Array.findFirstIndex(BUMPS, (candidate) => {
      return candidate === bump;
    }),
    Function.constant(0),
  );
};

/**
 * The larger of two bumps.
 */
export const larger = (first: Bump, second: Bump) => {
  if (rank(second) > rank(first)) {
    return second;
  }

  return first;
};

/**
 * Whether a prerelease's stable part, read through `part`, already is what the bump makes: `x.0.0` for `major`,
 * `x.y.0` for `minor`, any for `patch`.
 */
const isReachedBy = (bump: Bump, part: (index: number) => number) => {
  return Match.value(bump).pipe(
    Match.when('major', () => {
      return part(1) === 0 && part(2) === 0;
    }),
    Match.when('minor', () => {
      return part(2) === 0;
    }),
    Match.when('patch', Function.constTrue),
    Match.exhaustive,
  );
};

/**
 * A version bumped once to a stable version, as semver does: `1.2.3` by `minor` is `1.3.0`; a prerelease whose stable
 * part already is the bump's (`1.3.0-beta.1` by `minor`, `2.0.0-beta.0` by `major`) becomes that stable part.
 */
const bumpedStable = (version: string, bump: Bump) => {
  const [stable, ...prerelease] = String.split(version, '-');
  const parts = pipe(stable, String.split('.'), Array.map(Number.parse), Array.getSomes);

  /**
   * The version's part at an index, 0 where it has none.
   */
  const part = (index: number) => {
    return Option.getOrElse(Array.get(parts, index), Function.constant(0));
  };

  if (Array.isReadonlyArrayNonEmpty(prerelease) && isReachedBy(bump, part)) {
    return stable;
  }

  return Match.value(bump).pipe(
    Match.when('major', () => {
      return `${part(0) + 1}.0.0`;
    }),
    Match.when('minor', () => {
      return `${part(0)}.${part(1) + 1}.0`;
    }),
    Match.when('patch', () => {
      return `${part(0)}.${part(1)}.${part(2) + 1}`;
    }),
    Match.exhaustive,
  );
};

/**
 * The next prerelease of a train's tag: a version already in the train counts up (`1.3.0-beta.0` to `1.3.0-beta.1`),
 * any other is bumped and enters it at 0 (`1.2.3` by `minor` to `1.3.0-beta.0`).
 */
const nextPrerelease = (version: string, bump: Bump, tag: string) => {
  const [stable, ...rest] = String.split(version, `-${tag}.`);
  const count = pipe(Array.head(rest), Option.flatMap(Number.parse));

  return Option.match(count, {
    onNone: () => {
      return `${bumpedStable(version, bump)}-${tag}.0`;
    },
    onSome: (current) => {
      return `${stable}-${tag}.${current + 1}`;
    },
  });
};

/**
 * A version bumped once, as a prerelease of the train's tag while one runs.
 */
export const bumped = (version: string, bump: Bump, prerelease: Option.Option<string>) => {
  return Option.match(prerelease, {
    onNone: () => {
      return bumpedStable(version, bump);
    },
    onSome: (tag) => {
      return nextPrerelease(version, bump, tag);
    },
  });
};
