import { assert, describe, it } from '@effect/vitest';
import { DateTime, Option } from 'effect';

import { momentWords } from '#src/shared/model/moment-words.ts';

/**
 * Half past midnight on 14 March, where the reader is and it is an hour later than in UTC.
 */
const NOW = Option.getOrThrow(
  DateTime.makeZoned('2026-03-13T23:30:00Z', {
    timeZone: 'Europe/Berlin',
  }),
);

describe('The words for a moment', () => {
  it.each([
    { time: '2026-03-13T23:05:00Z', words: '00:05' },
    { time: '2026-03-14T20:15:00Z', words: '21:15' },
    { time: '2026-03-13T22:55:00Z', words: '13 Mar, 23:55' },
    { time: '2025-12-31T08:00:00Z', words: '31 Dec, 09:00' },
  ])('says $words, with the day only where it is not the reader’s today', ({ time, words }) => {
    assert.strictEqual(momentWords(Option.getOrThrow(DateTime.make(time)).pipe(DateTime.toUtc), NOW), words);
  });
});
