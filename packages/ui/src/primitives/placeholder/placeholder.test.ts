import { assert, describe, it } from '@effect/vitest';
import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { Placeholder } from '#src/primitives/placeholder/placeholder.ts';

/**
 * A title, as a query fetches it.
 */
const Title = Schema.NonEmptyString;

/**
 * The stand-in for a title that is still loading.
 */
const STAND_IN = Placeholder.make(Title, 'A title of typical length');

describe('Placeholder values', () => {
  it('stands in for a value that is still loading, with a value of its schema', () => {
    const shown = Placeholder.make(Title, 'A title of typical length');

    assert.isTrue(Placeholder.isPlaceholder(shown));
    assert.strictEqual(shown.value, 'A title of typical length');
  });

  it('holds a value once it has loaded', () => {
    const shown = Placeholder.loaded('Summer');

    assert.isFalse(Placeholder.isPlaceholder(shown));
    assert.strictEqual(shown.value, 'Summer');
  });

  it('shows the stand-in while a query has no result yet', () => {
    const shown = Placeholder.of(AsyncResult.initial<string>(true), STAND_IN);

    assert.strictEqual(shown, STAND_IN);
  });

  it('shows the value once a query holds one, and keeps it while a refetch is waiting', () => {
    const shown = Placeholder.of(AsyncResult.success('Summer'), STAND_IN);

    const refetching = Placeholder.of(
      AsyncResult.success('Summer', {
        waiting: true,
      }),
      STAND_IN,
    );

    assert.deepStrictEqual(shown, Placeholder.loaded('Summer'));
    assert.deepStrictEqual(refetching, Placeholder.loaded('Summer'));
  });
});
