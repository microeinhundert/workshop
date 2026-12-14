import { assert, describe, it } from '@effect/vitest';
import { Number, Option, Predicate, Schema } from 'effect';

import { nextPageOf, PageNumberContinuationSchema } from '#src/shared/model/provider-continuations.ts';

/**
 * Whether a continuation is one a cursor can hold.
 */
const isHeld = Schema.is(PageNumberContinuationSchema);

/**
 * The last page number a cursor can hold.
 */
const LAST_PAGE = 9999;

describe('where a search by page number continues', () => {
  it.prop('continues only where a cursor can hold the position, whatever page and page count a provider names', [Schema.Int, Schema.Int], ([page, pages]) => {
    assert.deepStrictEqual(Option.filter(nextPageOf(page, pages), Predicate.not(isHeld)), Option.none());
  });

  it.prop('continues at every position a cursor can hold, from the page before it', [PageNumberContinuationSchema], ([continuation]) => {
    const page = Option.getOrThrow(Number.parse(continuation.page));

    assert.deepStrictEqual(nextPageOf(page - 1, page), Option.some(continuation));
  });

  it('ends at the last page of the search', () => {
    assert.deepStrictEqual(nextPageOf(3, 3), Option.none());
  });

  it('ends at the last page a cursor can hold, though the search has more', () => {
    assert.deepStrictEqual(
      [nextPageOf(LAST_PAGE - 1, 20_000), nextPageOf(LAST_PAGE, 20_000)],
      [
        Option.some({
          page: '9999',
        }),
        Option.none(),
      ],
    );
  });
});
