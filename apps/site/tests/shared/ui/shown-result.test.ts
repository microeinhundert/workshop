import { assert, describe, it } from '@effect/vitest';
import { Placeholder } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { Cause, Option, Result, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { requireShownResult } from '#src/shared/ui/shown-result.ts';

/**
 * The stand-in the cases show while their query holds nothing.
 */
const STAND_IN = Placeholder.make(Schema.String, 'stand-in');

/**
 * The failure the cases' query ends with.
 */
const MISSING = NotFoundError.make({
  message: 'Group not found',
});

describe('Shown result', () => {
  it('shows the stand-in while the query has no result', () => {
    assert.deepStrictEqual(requireShownResult(AsyncResult.initial(), STAND_IN), Result.succeed(STAND_IN));
  });

  it('shows the value the query holds', () => {
    assert.deepStrictEqual(requireShownResult(AsyncResult.success('saved'), STAND_IN), Result.succeed(Placeholder.loaded('saved')));
  });

  it('shows the failure of a query that never held a value', () => {
    assert.deepStrictEqual(requireShownResult(MISSING.pipe(Cause.fail, AsyncResult.failure), STAND_IN), Result.fail('Group not found'));
  });

  it('keeps the value held when a refetch fails', () => {
    const refetched = AsyncResult.failure(MISSING.pipe(Cause.fail), {
      previousSuccess: Option.some(AsyncResult.success('saved')),
    });

    assert.deepStrictEqual(requireShownResult(refetched, STAND_IN), Result.succeed(Placeholder.loaded('saved')));
  });
});
