import { Array, Number, Tuple } from 'effect';

import type { DatabaseWrite } from '#src/shared/model/database-call.ts';

/**
 * Something the Dashboard says that GitHub does not bear out.
 */
export interface Correction {
  readonly found: string;
  /**
   * What puts it right; none where only the owner or a session can say what is right.
   */
  readonly writes: readonly DatabaseWrite[];
}

/**
 * A finding that no write puts right by itself.
 */
export const toLookAt = (found: string): Correction => {
  return {
    found,
    writes: [],
  };
};

/**
 * How many changes one call of the tool `db_write` takes.
 */
const WRITES_AT_ONCE = 50;

/**
 * The first call, with as many as it takes whole, and what is left for the next.
 */
const filledCall = (together: readonly [Correction['writes'], ...Correction['writes'][]]) => {
  const sizes = Array.scan(together, 0, (size, writes) => {
    return size + writes.length;
  });

  const fitting = Array.takeWhile(Array.drop(sizes, 1), (size) => {
    return size <= WRITES_AT_ONCE;
  });

  const { 0: first, 1: left } = Array.splitAt(together, Number.max(1, fitting.length));

  return Tuple.make(Array.flatten(first), left);
};

/**
 * What puts these right, call by call. The database takes a call whole or not at all, so the writes of
 * one correction are never split: the merge would be gone, and nobody would know that the log lacks it.
 */
export const callsOf = (corrections: readonly Correction[]): readonly (readonly DatabaseWrite[])[] => {
  const together = Array.map(corrections, ({ writes }) => {
    return writes;
  });

  return Array.chop(Array.filter(together, Array.isReadonlyArrayNonEmpty), filledCall);
};
