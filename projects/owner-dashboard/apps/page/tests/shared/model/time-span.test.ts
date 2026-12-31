import { assert, describe, it } from '@effect/vitest';
import { TimeSpanSchema } from '@microeinhundert/owner-dashboard-documents';
import { DateTime, Option, Schema } from 'effect';

import { expectedWords, spanWords } from '#src/shared/model/time-span.ts';

/**
 * Noon on 28 March, where the reader is. The clocks change in the night that follows.
 */
const NOW = Option.getOrThrow(
  DateTime.makeZoned('2026-03-28T11:00:00Z', {
    timeZone: 'Europe/Berlin',
  }),
);

/**
 * Reads a stored span.
 */
const readSpan = Schema.decodeOption(TimeSpanSchema);

describe('The words for a span', () => {
  it.each([
    { from: '2026-03-28T13:00:00Z', to: '2026-03-28T16:00:00Z', words: 'today, 14:00 to 17:00' },
    { from: '2026-03-29T07:00:00Z', to: '2026-03-29T08:30:00Z', words: 'tomorrow, 09:00 to 10:30' },
    { from: '2026-03-28T10:00:00Z', to: '2026-03-28T11:00:00Z', words: 'today, 11:00 to 12:00' },
    { from: '2026-03-28T09:00:00Z', to: '2026-03-28T10:59:00Z', words: 'later than expected' },
    { from: '2026-03-28T12:00:00Z', to: '2026-03-28T16:01:00Z', words: 'this afternoon' },
    { from: '2026-03-28T12:00:00Z', to: '2026-03-28T19:00:00Z', words: 'this afternoon to this evening' },
    { from: '2026-03-28T21:30:00Z', to: '2026-03-28T23:30:00Z', words: 'this evening to early tomorrow' },
    { from: '2026-03-29T06:00:00Z', to: '2026-03-30T13:00:00Z', words: 'tomorrow morning to 30 March afternoon' },
  ])('says $words', ({ from, to, words }) => {
    const said = Option.map(
      readSpan({
        from,
        to,
      }),
      (span) => {
        return spanWords(span, NOW);
      },
    );

    assert.deepStrictEqual(said, Option.some(words));
  });

  it('is none where it ends before it starts', () => {
    const swapped = readSpan({
      from: '2026-03-28T16:00:00Z',
      to: '2026-03-28T13:00:00Z',
    });

    assert.deepStrictEqual(swapped, Option.none());
  });

  it('calls the night that has begun tonight', () => {
    const now = DateTime.subtract(NOW, {
      hours: 11,
    });

    const said = Option.map(
      readSpan({
        from: '2026-03-28T00:30:00Z',
        to: '2026-03-28T04:00:00Z',
      }),
      (span) => {
        return spanWords(span, now);
      },
    );

    assert.deepStrictEqual(said, Option.some('tonight'));
  });

  describe('The sentence that says when something is expected', () => {
    it.each([
      { from: '2026-03-28T13:00:00Z', to: '2026-03-28T16:00:00Z', words: 'Expected today, 14:00 to 17:00.' },
      { from: '2026-03-28T09:00:00Z', to: '2026-03-28T10:59:00Z', words: 'Later than expected.' },
    ])('says $words', ({ from, to, words }) => {
      const said = Option.map(
        readSpan({
          from,
          to,
        }),
        (span) => {
          return expectedWords(span, NOW);
        },
      );

      assert.deepStrictEqual(said, Option.some(words));
    });
  });
});
