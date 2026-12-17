import { assert, describe, it } from '@effect/vitest';
import { Duration } from 'effect';

import { staleEntries } from '#src/features/session/model/stale-entries.ts';

/**
 * A moment, in epoch milliseconds.
 */
const NOW = 100 * 24 * 60 * 60 * 1000;

/**
 * The moment the given number of days before {@link NOW}.
 */
const daysAgo = (days: number) => {
  return NOW - Duration.toMillis(Duration.days(days));
};

/**
 * A question for the entries older than 14 days, keeping `own`, with room for the given number of answers.
 */
const olderThanTwoWeeks = (limit: number) => {
  return {
    keep: ['own'],
    limit,
    maxAge: Duration.days(14),
    now: NOW,
  };
};

describe('The stale entries of a listing', () => {
  it('are those whose every known time lies further back than the age, oldest first', () => {
    const listing = [
      {
        modified: [daysAgo(20), daysAgo(15)],
        name: 'old',
      },
      {
        modified: [daysAgo(40)],
        name: 'older',
      },
      {
        modified: [daysAgo(30), daysAgo(1)],
        name: 'written-yesterday',
      },
      {
        modified: [daysAgo(14)],
        name: 'exactly-the-age',
      },
    ];

    assert.deepStrictEqual(staleEntries(listing, olderThanTwoWeeks(10)), ['older', 'old']);
  });

  it('never hold a kept name, an entry without a known time or one whose time lies ahead', () => {
    const listing = [
      {
        modified: [daysAgo(90)],
        name: 'own',
      },
      {
        modified: [],
        name: 'unknown',
      },
      {
        modified: [daysAgo(-3)],
        name: 'ahead',
      },
    ];

    assert.deepStrictEqual(staleEntries(listing, olderThanTwoWeeks(10)), []);
  });

  it('are cut to the limit, the oldest kept', () => {
    const listing = [
      {
        modified: [daysAgo(20)],
        name: 'c',
      },
      {
        modified: [daysAgo(60)],
        name: 'a',
      },
      {
        modified: [daysAgo(40)],
        name: 'b',
      },
    ];

    assert.deepStrictEqual(staleEntries(listing, olderThanTwoWeeks(2)), ['a', 'b']);
  });
});
