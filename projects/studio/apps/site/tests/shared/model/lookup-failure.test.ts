import { assert, describe, it } from '@effect/vitest';
import { Cause, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import { lookupFailure, type LookupFailureSchema } from '#src/shared/model/lookup-failure.ts';
import { NotFoundError, OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * The Studio failure a lookup of a missing result ends with.
 */
const RESULT_MISSING = NotFoundError.make({
  message: 'Generation not found',
});

describe('Lookup failure', () => {
  it.each<{
    readonly failure: Option.Option<typeof LookupFailureSchema.Type>;
    readonly name: string;
    readonly result: AsyncResult.AsyncResult<string, StreamFailure>;
  }>([
    {
      failure: Option.none(),
      name: 'a lookup waiting for its first result',
      result: AsyncResult.initial(true),
    },
    {
      failure: Option.none(),
      name: 'a lookup that holds its record',
      result: AsyncResult.success('result'),
    },
    {
      failure: Option.none(),
      name: 'a failed refetch of a lookup that holds its record',
      result: AsyncResult.fail(RESULT_MISSING, {
        previousSuccess: Option.some(AsyncResult.success('result')),
      }),
    },
    {
      failure: Option.some('NotFoundError'),
      name: 'a lookup of a missing result',
      result: AsyncResult.fail(RESULT_MISSING),
    },
    {
      failure: Option.some('OperationError'),
      name: 'a lookup of a group Studio could not load',
      result: AsyncResult.fail(
        OperationError.make({
          message: 'Studio could not load the group',
        }),
      ),
    },
    {
      failure: Option.some(undefined),
      name: 'a lookup that ended without a Studio failure',
      result: AsyncResult.failure(Cause.interrupt()),
    },
  ])('reports $name', ({ failure, result }) => {
    assert.deepStrictEqual(lookupFailure(result), failure);
  });
});
