import { Array } from 'effect';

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
 * Everything that puts these right.
 */
export const writesOf = (corrections: readonly Correction[]): readonly DatabaseWrite[] => {
  return Array.flatMap(corrections, ({ writes }) => {
    return writes;
  });
};
