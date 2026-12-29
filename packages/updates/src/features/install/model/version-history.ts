import { Array, Equal, pipe, Schema } from 'effect';

import { Version, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * How many starts of a Version in a row may end without an outcome before it counts as one that does not start. One
 * says nothing about it: the person may have changed their mind, or the machine went down.
 */
const TRIES = 2;

/**
 * How often an archive may arrive damaged before it counts as damaged at its source. Once may come from the way.
 */
const DAMAGED_ARRIVALS = 2;

/**
 * What an installation knows of the Versions it has started and fetched, beyond which ones are there.
 */
export const VersionHistory = Schema.Struct({
  /**
   * The hash of each archive an update brought that was damaged, once for each time.
   */
  damaged: Schema.Array(Version.fields.sha256),
  /**
   * The Versions that did not start, which are never fetched again.
   */
  refused: Schema.Array(VersionNumber),
  /**
   * The Versions whose start began and has no outcome, once for each such start.
   */
  tried: Schema.Array(VersionNumber),
  /**
   * The Versions that have worked.
   */
  working: Schema.Array(VersionNumber),
});

/**
 * What an installation knows of the Versions it has started and fetched.
 */
export type VersionHistory = typeof VersionHistory.Type;

/**
 * The history of an installation that has started nothing yet, or whose Versions are older than any history.
 */
export const EMPTY_HISTORY: VersionHistory = {
  damaged: [],
  refused: [],
  tried: [],
  working: [],
};

/**
 * Whether a text is another one than the given.
 */
const isNot = (text: string) => {
  return (other: string) => {
    return other !== text;
  };
};

/**
 * How often a list names a text.
 */
const timesIn = (texts: readonly string[], text: string) => {
  return Array.countBy(texts, Equal.equals(text));
};

/**
 * Whether a Version has worked.
 */
export const hasWorked = ({ working }: VersionHistory, version: VersionNumber) => {
  return Array.contains(working, version);
};

/**
 * The Versions that were tried and did not start. That one has worked
 * weighs more than that it did not start, should a file say both.
 */
export const refusedOf = ({ refused, working }: VersionHistory) => {
  return Array.difference(refused, working);
};

/**
 * Whether a Version was tried and did not start.
 */
export const isRefused = (history: VersionHistory, version: VersionNumber) => {
  return Array.contains(refusedOf(history), version);
};

/**
 * Whether an archive is damaged at its source, so that fetching it again brings the same.
 */
export const isDamaged = ({ damaged }: VersionHistory, sha256: string) => {
  return timesIn(damaged, sha256) >= DAMAGED_ARRIVALS;
};

/**
 * The history once a start of a Version has begun. Nothing is kept of one whose outcome is known already.
 */
export const withTry = (history: VersionHistory, version: VersionNumber): VersionHistory => {
  if (hasWorked(history, version) || isRefused(history, version)) {
    return history;
  }

  return {
    ...history,
    tried: Array.append(history.tried, version),
  };
};

/**
 * The history once a Version works. It may have been refused before, where it is the only one there is.
 */
export const withWorking = (history: VersionHistory, version: VersionNumber): VersionHistory => {
  if (hasWorked(history, version)) {
    return history;
  }

  return {
    ...history,
    refused: Array.filter(history.refused, isNot(version)),
    tried: Array.filter(history.tried, isNot(version)),
    working: Array.append(history.working, version),
  };
};

/**
 * The history once a Version did not start. One that has worked is
 * not refused: what keeps it from starting now is not the Version.
 */
export const withRefused = (history: VersionHistory, version: VersionNumber): VersionHistory => {
  if (hasWorked(history, version) || isRefused(history, version)) {
    return history;
  }

  return {
    ...history,
    refused: Array.append(history.refused, version),
    tried: Array.filter(history.tried, isNot(version)),
  };
};

/**
 * The history once the starts without an outcome are counted: a Version is refused where it had too many of them.
 */
export const withTriesCounted = (history: VersionHistory): VersionHistory => {
  return pipe(
    Array.dedupe(history.tried),
    Array.filter((version) => {
      return timesIn(history.tried, version) >= TRIES;
    }),
    Array.reduce(history, withRefused),
  );
};

/**
 * The history once an archive arrived damaged.
 */
export const withDamaged = (history: VersionHistory, sha256: string): VersionHistory => {
  if (isDamaged(history, sha256)) {
    return history;
  }

  return {
    ...history,
    damaged: Array.append(history.damaged, sha256),
  };
};

/**
 * The Versions one history refuses and the one before it did not.
 */
export const newlyRefused = (before: VersionHistory, after: VersionHistory) => {
  return Array.difference(refusedOf(after), refusedOf(before));
};
